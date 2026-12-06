// Signing test T1: is a Rosen-style EdDSA threshold signature accepted by Kadena?
//
// This program uses the same threshold library and the same calls as Rosen's
// tss-api service (bnb-chain/tss-lib v2.0.2, Edwards curve):
//   - key generation:  eddsaKeygen.NewLocalParty(params, outCh, endCh)
//   - signing:         eddsaSigning.NewLocalParty(msg, params, key, outCh, endCh, len(msgBytes))
//   - public key:      edwards.NewPublicKey(x, y).Serialize()
//
// The parties run in one process and exchange protocol messages in memory.
// Rosen's guards exchange the same messages over their peer-to-peer network,
// so the resulting signature has the same form.
//
// It creates a 2-of-3 key, builds Kadena commands whose only signer is the
// aggregated key, signs each command hash with two of the three shares, checks
// the signature with Go's standard ed25519 verifier, and writes request bodies
// for a Kadena node's /local endpoint (see run.sh).
//
// Test keys are generated fresh on every run and are never written to disk.
package main

import (
	"crypto/ed25519"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math/big"
	"os"
	"path/filepath"
	"time"

	"github.com/bnb-chain/tss-lib/v2/common"
	eddsaKeygen "github.com/bnb-chain/tss-lib/v2/eddsa/keygen"
	eddsaSigning "github.com/bnb-chain/tss-lib/v2/eddsa/signing"
	"github.com/bnb-chain/tss-lib/v2/tss"
	"github.com/decred/dcrd/dcrec/edwards/v2"
	"golang.org/x/crypto/blake2b"
)

const (
	parties   = 3
	threshold = 1 // tss-lib convention: threshold+1 parties must sign, so 2-of-3
	networkID = "mainnet01"
	chainID   = "2"
)

// route delivers one protocol message to its recipients.
func route(msg tss.Message, ps []tss.Party, errCh chan<- *tss.Error) {
	bz, _, err := msg.WireBytes()
	if err != nil {
		errCh <- ps[0].WrapError(err)
		return
	}
	from := msg.GetFrom()
	deliver := func(p tss.Party) {
		if p.PartyID().Index == from.Index {
			return
		}
		go func() {
			if _, err := p.UpdateFromBytes(bz, from, msg.IsBroadcast()); err != nil {
				errCh <- err
			}
		}()
	}
	if msg.GetTo() == nil {
		for _, p := range ps {
			deliver(p)
		}
		return
	}
	for _, to := range msg.GetTo() {
		deliver(ps[to.Index])
	}
}

func keygen() ([]eddsaKeygen.LocalPartySaveData, tss.SortedPartyIDs, error) {
	pIDs := tss.GenerateTestPartyIDs(parties)
	ctx := tss.NewPeerContext(pIDs)
	outCh := make(chan tss.Message, parties*parties)
	endCh := make(chan *eddsaKeygen.LocalPartySaveData, parties)
	errCh := make(chan *tss.Error, parties)
	ps := make([]tss.Party, parties)
	for i := 0; i < parties; i++ {
		params := tss.NewParameters(tss.Edwards(), ctx, pIDs[i], parties, threshold)
		ps[i] = eddsaKeygen.NewLocalParty(params, outCh, endCh)
	}
	for _, p := range ps {
		go func(p tss.Party) {
			if err := p.Start(); err != nil {
				errCh <- err
			}
		}(p)
	}
	keys := make([]eddsaKeygen.LocalPartySaveData, parties)
	done := 0
	timeout := time.After(2 * time.Minute)
	for done < parties {
		select {
		case err := <-errCh:
			return nil, nil, fmt.Errorf("keygen: %v", err)
		case msg := <-outCh:
			route(msg, ps, errCh)
		case save := <-endCh:
			idx, err := save.OriginalIndex()
			if err != nil {
				return nil, nil, err
			}
			keys[idx] = *save
			done++
		case <-timeout:
			return nil, nil, fmt.Errorf("keygen timed out")
		}
	}
	return keys, pIDs, nil
}

// sign produces a threshold signature over msg using the given signers
// (indexes into keys). The signing call mirrors Rosen's tss-api.
func sign(msg []byte, keys []eddsaKeygen.LocalPartySaveData, allIDs tss.SortedPartyIDs, signers []int) ([]byte, error) {
	var unsorted tss.UnSortedPartyIDs
	for _, i := range signers {
		unsorted = append(unsorted, tss.NewPartyID(allIDs[i].Id, allIDs[i].Moniker, allIDs[i].KeyInt()))
	}
	signIDs := tss.SortPartyIDs(unsorted)
	ctx := tss.NewPeerContext(signIDs)
	n := len(signIDs)
	outCh := make(chan tss.Message, n*n)
	endCh := make(chan *common.SignatureData, n)
	errCh := make(chan *tss.Error, n)
	ps := make([]tss.Party, n)
	m := new(big.Int).SetBytes(msg)
	for i, id := range signIDs {
		var key eddsaKeygen.LocalPartySaveData
		found := false
		for _, k := range keys {
			if k.ShareID.Cmp(id.KeyInt()) == 0 {
				key, found = k, true
			}
		}
		if !found {
			return nil, fmt.Errorf("no key share for signer %s", id.Id)
		}
		params := tss.NewParameters(tss.Edwards(), ctx, id, n, threshold)
		ps[i] = eddsaSigning.NewLocalParty(m, params, key, outCh, endCh, len(msg))
	}
	for _, p := range ps {
		go func(p tss.Party) {
			if err := p.Start(); err != nil {
				errCh <- err
			}
		}(p)
	}
	timeout := time.After(2 * time.Minute)
	for {
		select {
		case err := <-errCh:
			return nil, fmt.Errorf("sign: %v", err)
		case msg := <-outCh:
			route(msg, ps, errCh)
		case sig := <-endCh:
			return sig.Signature, nil
		case <-timeout:
			return nil, fmt.Errorf("sign timed out")
		}
	}
}

type testCase struct {
	Name     string `json:"name"`
	Signers  []int  `json:"signers"`
	Cmd      string `json:"cmd"`
	Hash     string `json:"hash"`
	HashHex  string `json:"hashHex"`
	Sig      string `json:"sig"`
	StdlibOK bool   `json:"ed25519StdlibVerifies"`
	Expect   string `json:"expect"`
}

func buildCmd(pubHex, code string, data map[string]any, clist []map[string]any, nonce string, created int64) string {
	signer := map[string]any{"pubKey": pubHex, "scheme": "ED25519"}
	if clist != nil {
		signer["clist"] = clist
	}
	cmd := map[string]any{
		"networkId": networkID,
		"payload":   map[string]any{"exec": map[string]any{"code": code, "data": data}},
		"signers":   []any{signer},
		"meta": map[string]any{
			"chainId": chainID, "sender": "k:" + pubHex,
			"gasLimit": 2500, "gasPrice": 0.0000001, "ttl": 28800, "creationTime": created,
		},
		"nonce": nonce,
	}
	bz, _ := json.Marshal(cmd)
	return string(bz)
}

func writeBody(dir, name, cmd, hashB64, sigHex string) error {
	body := map[string]any{"cmd": cmd, "hash": hashB64, "sigs": []any{map[string]string{"sig": sigHex}}}
	bz, _ := json.MarshalIndent(body, "", "  ")
	return os.WriteFile(filepath.Join(dir, name+".json"), bz, 0o644)
}

func main() {
	outDir := "out"
	if len(os.Args) > 1 {
		outDir = os.Args[1]
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		panic(err)
	}

	keys, ids, err := keygen()
	if err != nil {
		panic(err)
	}
	pub := edwards.NewPublicKey(keys[0].EDDSAPub.X(), keys[0].EDDSAPub.Y()).Serialize()
	pubHex := hex.EncodeToString(pub)
	created := time.Now().Unix() - 60
	other := "k:" + "0000000000000000000000000000000000000000000000000000000000000001"

	paymentCode := fmt.Sprintf(`(coin.transfer-create "k:%s" "%s" (read-keyset "ks") 1.0)`, pubHex, other)
	paymentData := map[string]any{"ks": map[string]any{"keys": []string{other[2:]}, "pred": "keys-all"}}
	paymentCaps := []map[string]any{
		{"name": "coin.GAS", "args": []any{}},
		{"name": "coin.TRANSFER", "args": []any{"k:" + pubHex, other, map[string]any{"decimal": "1.0"}}},
	}

	specs := []struct {
		name, code, nonce, expect string
		data                      map[string]any
		clist                     []map[string]any
		signers                   []int
		leadingZero               bool
	}{
		{"1-simple-guards-0-1", "(+ 1 2)", "rosen-kadena-t1-a", "signature accepted, result 3", map[string]any{}, nil, []int{0, 1}, false},
		{"2-simple-guards-1-2", "(+ 1 2)", "rosen-kadena-t1-b", "signature accepted, result 3", map[string]any{}, nil, []int{1, 2}, false},
		{"3-payment-shape-guards-0-2", paymentCode, "0000000000000000000000000000000000000000000000000000000000000abc", "signature accepted; execution fails only because the test account has no funds", paymentData, paymentCaps, []int{0, 2}, false},
		{"4-hash-leading-zero-byte", "(+ 1 2)", "", "signature accepted, result 3 (hash begins with a zero byte)", map[string]any{}, nil, []int{0, 1}, true},
	}

	var results []testCase
	for _, s := range specs {
		cmd := buildCmd(pubHex, s.code, s.data, s.clist, s.nonce, created)
		h := blake2b.Sum256([]byte(cmd))
		if s.leadingZero {
			for i := 0; h[0] != 0; i++ {
				cmd = buildCmd(pubHex, s.code, s.data, s.clist, fmt.Sprintf("rosen-kadena-t1-z-%d", i), created)
				h = blake2b.Sum256([]byte(cmd))
			}
		}
		sig, err := sign(h[:], keys, ids, s.signers)
		if err != nil {
			panic(err)
		}
		hashB64 := base64.RawURLEncoding.EncodeToString(h[:])
		tc := testCase{
			Name: s.name, Signers: s.signers, Cmd: cmd, Hash: hashB64, HashHex: hex.EncodeToString(h[:]),
			Sig: hex.EncodeToString(sig), StdlibOK: ed25519.Verify(ed25519.PublicKey(pub), h[:], sig), Expect: s.expect,
		}
		results = append(results, tc)
		if err := writeBody(outDir, s.name, cmd, hashB64, tc.Sig); err != nil {
			panic(err)
		}
	}

	// Negative control: the first case with one signature byte changed must be rejected.
	bad := []byte(results[0].Sig)
	if bad[0] == 'a' {
		bad[0] = 'b'
	} else {
		bad[0] = 'a'
	}
	if err := writeBody(outDir, "5-control-corrupted-signature", results[0].Cmd, results[0].Hash, string(bad)); err != nil {
		panic(err)
	}

	summary := map[string]any{"scheme": "2-of-3 EdDSA threshold (bnb-chain/tss-lib v2.0.2)", "aggregatedPublicKey": pubHex, "account": "k:" + pubHex, "cases": results}
	bz, _ := json.MarshalIndent(summary, "", "  ")
	if err := os.WriteFile(filepath.Join(outDir, "summary.json"), bz, 0o644); err != nil {
		panic(err)
	}
	fmt.Printf("aggregated public key: %s\n", pubHex)
	for _, r := range results {
		fmt.Printf("%-32s signers %v  stdlib ed25519 verify: %v\n", r.Name, r.Signers, r.StdlibOK)
	}
}
