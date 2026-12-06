// Threshold signer for the devnet run.
//
// It stands in for Rosen's tss-api service: it uses the same threshold library
// and the same calls (bnb-chain/tss-lib v2.0.2, Edwards curve), with the three
// parties running in one process instead of on three guards.
//
//	signer keygen <dir>                 create a 2-of-3 key, write the three
//	                                    shares to <dir>, print the public key
//	signer sign <dir> <hex> <i,j>       sign the message with shares i and j,
//	                                    print the signature
//
// The shares are test keys of one devnet run. They are written to the run
// directory on the devnet server only and must never be used for real funds.
package main

import (
	"crypto/ed25519"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math/big"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/bnb-chain/tss-lib/v2/common"
	eddsaKeygen "github.com/bnb-chain/tss-lib/v2/eddsa/keygen"
	eddsaSigning "github.com/bnb-chain/tss-lib/v2/eddsa/signing"
	"github.com/bnb-chain/tss-lib/v2/tss"
	"github.com/decred/dcrd/dcrec/edwards/v2"
)

const (
	parties   = 3
	threshold = 1 // tss-lib convention: threshold+1 parties must sign, so 2-of-3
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

type partyFile struct {
	ID      string                         `json:"id"`
	Moniker string                         `json:"moniker"`
	Key     string                         `json:"key"`
	Share   eddsaKeygen.LocalPartySaveData `json:"share"`
}

func publicKey(key eddsaKeygen.LocalPartySaveData) []byte {
	return edwards.NewPublicKey(key.EDDSAPub.X(), key.EDDSAPub.Y()).Serialize()
}

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, format+"\n", args...)
	os.Exit(1)
}

func runKeygen(dir string) {
	keys, ids, err := keygen()
	if err != nil {
		fail("%v", err)
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		fail("%v", err)
	}
	for i, key := range keys {
		bz, _ := json.Marshal(partyFile{ID: ids[i].Id, Moniker: ids[i].Moniker, Key: ids[i].KeyInt().String(), Share: key})
		if err := os.WriteFile(filepath.Join(dir, fmt.Sprintf("share-%d.json", i)), bz, 0o600); err != nil {
			fail("%v", err)
		}
	}
	fmt.Println(hex.EncodeToString(publicKey(keys[0])))
}

func runSign(dir, msgHex, signerList string) {
	msg, err := hex.DecodeString(msgHex)
	if err != nil || len(msg) == 0 {
		fail("the message must be hex")
	}
	keys := make([]eddsaKeygen.LocalPartySaveData, parties)
	var unsorted tss.UnSortedPartyIDs
	for i := 0; i < parties; i++ {
		bz, err := os.ReadFile(filepath.Join(dir, fmt.Sprintf("share-%d.json", i)))
		if err != nil {
			fail("%v", err)
		}
		var file partyFile
		if err := json.Unmarshal(bz, &file); err != nil {
			fail("share %d: %v", i, err)
		}
		key, ok := new(big.Int).SetString(file.Key, 10)
		if !ok {
			fail("share %d: bad party key", i)
		}
		// points lose their curve when read back from JSON
		for _, p := range file.Share.BigXj {
			p.SetCurve(tss.Edwards())
		}
		file.Share.EDDSAPub.SetCurve(tss.Edwards())
		keys[i] = file.Share
		unsorted = append(unsorted, tss.NewPartyID(file.ID, file.Moniker, key))
	}
	ids := tss.SortPartyIDs(unsorted)
	// order the shares like the sorted party ids
	ordered := make([]eddsaKeygen.LocalPartySaveData, parties)
	for i, id := range ids {
		for _, k := range keys {
			if k.ShareID.Cmp(id.KeyInt()) == 0 {
				ordered[i] = k
			}
		}
	}
	var signers []int
	for _, part := range strings.Split(signerList, ",") {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 || n >= parties {
			fail("bad signer list")
		}
		signers = append(signers, n)
	}
	sig, err := sign(msg, ordered, ids, signers)
	if err != nil {
		fail("%v", err)
	}
	if !ed25519.Verify(publicKey(ordered[0]), msg, sig) {
		fail("the threshold signature does not verify")
	}
	fmt.Println(hex.EncodeToString(sig))
}

func main() {
	switch {
	case len(os.Args) == 3 && os.Args[1] == "keygen":
		runKeygen(os.Args[2])
	case len(os.Args) == 5 && os.Args[1] == "sign":
		runSign(os.Args[2], os.Args[3], os.Args[4])
	default:
		fail("usage: signer keygen <dir> | signer sign <dir> <hex message> <i,j>")
	}
}
