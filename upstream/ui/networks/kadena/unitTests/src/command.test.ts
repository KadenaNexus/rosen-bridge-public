import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';
import { describe, expect, it } from 'vitest';

import {
  buildLockCode,
  buildLockCommand,
  fromPactDecimal,
  getTokenModule,
  hashCommand,
  hasUniqueJsonKeys,
  isSameCommand,
  readWalletSignature,
  toPactDecimal,
  verifyLockCommand,
  verifySignature,
} from '../../src/command';
import {
  EXTRACTOR_LOCK_CODE_REGEX,
  fromAddress,
  lockAddress,
  lockParams,
  nodeCommand,
  publicKey,
  secretKey,
} from './testData';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const signCommand = (cmd: string, key: Uint8Array = secretKey): string =>
  toHex(ed25519.sign(blake2b(new TextEncoder().encode(cmd), { dkLen: 32 }), key));

interface ParsedCommand {
  payload: { exec: { code: string; data: { rosen: { toAddress: string } } } };
  signers: Array<{ pubKey: string; clist?: Array<{ name: string; args: unknown[] }> }>;
  meta: { gasPrice: number };
  nonce: string;
}

const unsignedLock = () => {
  const cmd = buildLockCommand(lockParams);
  return { cmd: cmd, hash: hashCommand(cmd), publicKey: publicKey };
};

describe('hashCommand', () => {
  /**
   * @target hashCommand should return the hash a node gives to a command
   * @dependencies
   * @scenario
   * - run test with a real command
   * @expected
   * - the hash should be the request key of that command on mainnet
   */
  it('should return the hash a node gives to a command', () => {
    expect(hashCommand(nodeCommand.cmd)).toEqual(nodeCommand.hash);
  });
});

describe('verifySignature', () => {
  /**
   * @target verifySignature should accept only the signature of the given
   * key over the given command
   * @dependencies
   * @scenario
   * - sign a command with the test key
   * - verify it, then verify it against another command, another key and
   *   malformed inputs
   * @expected
   * - only the first check should be true
   */
  it('should accept only the signature of the given key over the given command', () => {
    const sig = signCommand(nodeCommand.cmd);

    expect(verifySignature(nodeCommand.cmd, publicKey, sig)).toBe(true);
    expect(verifySignature(`${nodeCommand.cmd} `, publicKey, sig)).toBe(false);
    expect(verifySignature(nodeCommand.cmd, 'ab'.repeat(32), sig)).toBe(false);
    expect(verifySignature(nodeCommand.cmd, publicKey, '00'.repeat(64))).toBe(false);
    expect(verifySignature(nodeCommand.cmd, publicKey, 'xyz')).toBe(false);
    expect(verifySignature(nodeCommand.cmd, 'xyz', sig)).toBe(false);
  });
});

describe('toPactDecimal', () => {
  /**
   * @target toPactDecimal should write an amount with a decimal point and
   * without losing a digit
   * @dependencies
   * @scenario
   * - run test for each amount
   * @expected
   * - the text should be the exact Pact decimal
   */
  it.each([
    [2500000000000n, 12, '2.5'],
    [1n, 12, '0.000000000001'],
    [6000123456789012n, 12, '6000.123456789012'],
    [10000000000000n, 12, '10.0'],
    [123456789012345678901234567890n, 12, '123456789012345678.90123456789'],
    [3n, 0, '3.0'],
    [1050000n, 6, '1.05'],
  ])('should write %s with %s decimals as %s', (amount, decimals, expected) => {
    expect(toPactDecimal(amount, decimals)).toEqual(expected);
    expect(fromPactDecimal(expected, decimals)).toEqual(amount);
  });

  /**
   * @target toPactDecimal should throw for an amount that is not positive
   * @dependencies
   * @scenario
   * - run test with zero and a negative amount
   * @expected
   * - it should throw
   */
  it('should throw for an amount that is not positive', () => {
    expect(() => toPactDecimal(0n, 12)).toThrow();
    expect(() => toPactDecimal(-1n, 12)).toThrow();
  });
});

describe('fromPactDecimal', () => {
  /**
   * @target fromPactDecimal should throw for text that is not an amount of
   * the token
   * @dependencies
   * @scenario
   * - run test for each text
   * @expected
   * - it should throw
   */
  it.each([['-1.0'], ['1e3'], ['abc'], [''], ['1.0000000000001']])(
    'should throw for %s',
    (text) => {
      expect(() => fromPactDecimal(text, 12)).toThrow();
    },
  );
});

describe('getTokenModule', () => {
  /**
   * @target getTokenModule should map KDA to the coin module and leave
   * other tokens as they are
   * @dependencies
   * @scenario
   * - run test
   * @expected
   * - `kda` should give `coin`, a module name should give itself
   */
  it('should map KDA to the coin module and leave other tokens as they are', () => {
    expect(getTokenModule('kda')).toEqual('coin');
    expect(getTokenModule('free.rosen-test-token')).toEqual('free.rosen-test-token');
  });
});

describe('buildLockCode', () => {
  /**
   * @target buildLockCode should build code that the Rosen extractor
   * accepts as a lock
   * @dependencies
   * @scenario
   * - run test for KDA and for a token
   * - match the code against the rule of the extractor
   * @expected
   * - the code should be the single transfer call
   * - the rule should read the same module, sender, receiver and amount
   */
  it.each([
    ['coin', '2.5'],
    ['free.rosen-test-token', '10.0'],
    ['n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC', '0.000001'],
  ])('should build code that the Rosen extractor accepts for %s', (module, amount) => {
    const code = buildLockCode(module, fromAddress, lockAddress, amount);

    expect(code).toEqual(`(${module}.transfer "${fromAddress}" "${lockAddress}" ${amount})`);
    const match = EXTRACTOR_LOCK_CODE_REGEX.exec(code);
    expect(match).not.toBeNull();
    expect(match!.slice(1, 5)).toEqual([module, 'transfer', fromAddress, lockAddress]);
    expect(match![5]).toBeUndefined();
    expect(match![6]).toEqual(amount);
  });

  /**
   * @target buildLockCode should throw for input that would change the
   * shape of the code
   * @dependencies
   * @scenario
   * - run test for each input
   * @expected
   * - it should throw
   */
  it.each([
    ['a module with code in it', 'coin.transfer "a" "b" 1.0) (coin', fromAddress, '1.0'],
    ['a module with three parts', 'a.b.c', fromAddress, '1.0'],
    ['an account with a quote', 'coin', 'k:abc" "x', '1.0'],
    ['an account with a backslash', 'coin', 'k:abc\\', '1.0'],
    ['an account with a line break', 'coin', 'k:abc\n', '1.0'],
    ['an account that is not ASCII', 'coin', 'k:abcé', '1.0'],
    ['an empty account', 'coin', '', '1.0'],
    ['the bridge wallet as the sender', 'coin', lockAddress, '1.0'],
    ['an integer amount', 'coin', fromAddress, '1'],
    ['a negative amount', 'coin', fromAddress, '-1.0'],
    ['an amount with code in it', 'coin', fromAddress, '1.0) (coin.x'],
  ])('should throw for %s', (_description, module, from, amount) => {
    expect(() => buildLockCode(module, from, lockAddress, amount)).toThrow();
  });
});

describe('buildLockCommand', () => {
  /**
   * @target buildLockCommand should build the command of a lock
   * @dependencies
   * @scenario
   * - run test
   * - parse the command
   * @expected
   * - the code should be the single transfer
   * - the data should hold the Rosen request as text
   * - the one signer should be limited to gas and to this transfer
   * - the sender should pay the gas on the bridge chain
   * - the command should be plain ASCII
   */
  it('should build the command of a lock', () => {
    const cmd = buildLockCommand(lockParams);

    expect(JSON.parse(cmd)).toEqual({
      networkId: 'mainnet01',
      payload: {
        exec: {
          code: `(coin.transfer "${fromAddress}" "${lockAddress}" 2.5)`,
          data: {
            rosen: {
              to: 'ergo',
              toAddress: lockParams.toAddress,
              networkFee: '1000000',
              bridgeFee: '3000000',
            },
          },
        },
      },
      signers: [
        {
          pubKey: publicKey,
          clist: [
            { name: 'coin.GAS', args: [] },
            { name: 'coin.TRANSFER', args: [fromAddress, lockAddress, { decimal: '2.5' }] },
          ],
        },
      ],
      meta: {
        chainId: '2',
        sender: fromAddress,
        gasLimit: 2500,
        gasPrice: 0.00000001,
        ttl: 900,
        creationTime: 1796151362,
      },
      nonce: 'rosen:lock:1796151422',
    });
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the check is about them
    expect(/^[\x00-\x7f]+$/.test(cmd)).toBe(true);
  });

  /**
   * @target buildLockCommand should limit a token lock to the transfer
   * capability of that token
   * @dependencies
   * @scenario
   * - run test with a token module
   * @expected
   * - gas should still be paid in KDA
   * - the transfer capability should be the one of the token
   */
  it('should limit a token lock to the transfer capability of that token', () => {
    const command = JSON.parse(
      buildLockCommand({ ...lockParams, module: 'free.rosen-test-token', amount: '10.0' }),
    );

    expect(command.signers[0].clist.map((cap: { name: string }) => cap.name)).toEqual([
      'coin.GAS',
      'free.rosen-test-token.TRANSFER',
    ]);
  });

  /**
   * @target buildLockCommand should throw for input that cannot be part of
   * a lock
   * @dependencies
   * @scenario
   * - run test for each changed field
   * @expected
   * - it should throw
   */
  it.each([
    ['a public key that is not 64 hex characters', { publicKey: 'abc' }],
    ['a fee that is not an unsigned integer', { networkFee: '1.5' }],
    ['a negative fee', { bridgeFee: '-1' }],
    ['a target address that is not ASCII', { toAddress: 'addré' }],
    ['a target address with a quote', { toAddress: 'addr"' }],
    ['an empty target chain', { toChain: '' }],
  ])('should throw for %s', (_description, change) => {
    expect(() => buildLockCommand({ ...lockParams, ...change })).toThrow();
  });
});

describe('verifyLockCommand', () => {
  const { creationTime, nonce, ...expected } = lockParams;
  const now = creationTime + 60;

  /**
   * @target verifyLockCommand should accept the command that
   * buildLockCommand builds for the expected lock
   * @dependencies
   * @scenario
   * - build the command of a lock
   * - run test with the same lock and a current time one minute later
   * @expected
   * - it should not throw
   */
  it('should accept the command that buildLockCommand builds for the expected lock', () => {
    const cmd = buildLockCommand(lockParams);

    expect(() => verifyLockCommand(cmd, expected, now)).not.toThrow();
  });

  /**
   * @target verifyLockCommand should throw when anything in the command
   * differs from the expected lock
   * @dependencies
   * @scenario
   * - build the command of a lock with one field changed
   * - run test for each field against the expected lock
   * @expected
   * - it should throw
   */
  it.each([
    ['the amount', { amount: '2.6' }],
    ['the receiver', { lockAddress: `k:${'cd'.repeat(32)}` }],
    ['the sender', { fromAddress: `k:${'ab'.repeat(32)}` }],
    ['the signing key', { publicKey: 'ab'.repeat(32) }],
    ['the token', { module: 'free.rosen-test-token' }],
    ['the chain', { chainId: '1' }],
    ['the network', { networkId: 'testnet04' }],
    ['the target chain', { toChain: 'cardano' }],
    ['the target address', { toAddress: '9hZxV3YNSfbCqS6GEses7DhAVSatvaoNtdsiNvkimPGG2c8fzkG' }],
    ['a fee', { bridgeFee: '1' }],
  ])('should throw when the command differs in %s', (_description, change) => {
    const cmd = buildLockCommand({ ...lockParams, ...change });

    expect(() => verifyLockCommand(cmd, expected, now)).toThrow();
  });

  /**
   * @target verifyLockCommand should throw when the text of the command
   * was changed in a way that leaves the transfer itself as expected
   * @dependencies
   * @scenario
   * - build the command of the expected lock
   * - change its text: gas limit, gas price, time to live, a dropped
   *   capability list, an added capability, an added signer, an added
   *   field, another order of fields, added spaces
   * - run test for each
   * @expected
   * - it should throw
   */
  it.each([
    ['the gas limit', (c: string) => c.replace('"gasLimit":2500', '"gasLimit":150000')],
    ['the gas price', (c: string) => c.replace('"gasPrice":1e-8', '"gasPrice":1')],
    ['the time to live', (c: string) => c.replace('"ttl":900', '"ttl":172800')],
    ['a signer without capabilities', (c: string) => c.replace(/,"clist":\[.*?\]\}\]\}\]/, '}]')],
    [
      'an added capability',
      (c: string) =>
        c.replace(
          '{"name":"coin.GAS","args":[]}',
          '{"name":"coin.GAS","args":[]},{"name":"coin.ROTATE","args":[]}',
        ),
    ],
    [
      'an added signer',
      (c: string) => c.replace('"signers":[', `"signers":[{"pubKey":"${'ab'.repeat(32)}"},`),
    ],
    ['an added field', (c: string) => c.replace('"nonce":', '"verifiers":[],"nonce":')],
    [
      'another order of fields',
      (c: string) => {
        const p = JSON.parse(c);
        return JSON.stringify({
          nonce: p.nonce,
          meta: p.meta,
          signers: p.signers,
          payload: p.payload,
          networkId: p.networkId,
        });
      },
    ],
    ['added spaces', (c: string) => c.replace('{"networkId"', '{ "networkId"')],
  ])('should throw when the text of the command has %s', (_description, change) => {
    const original = buildLockCommand(lockParams);
    const cmd = change(original);
    expect(cmd).not.toEqual(original);

    expect(() => verifyLockCommand(cmd, expected, now)).toThrow();
  });

  /**
   * @target verifyLockCommand should throw when the command has a field
   * twice, even if JSON.parse reads the expected lock from it
   * @dependencies
   * @scenario
   * - build the command of the expected lock
   * - put a second value in front of its code, its signers, its meta data
   *   and its payload (a node runs the first value, JSON.parse returns the
   *   last, which is the expected one)
   * - run test for each
   * @expected
   * - JSON.parse should still return the expected command
   * - it should throw
   */
  it.each([
    ['code', '"code":"(coin.transfer \\"a\\" \\"attacker\\" 500.0)",'],
    ['signers', `"signers":[{"pubKey":"${'ab'.repeat(32)}"}],`],
    [
      'meta',
      '"meta":{"chainId":"1","sender":"x","gasLimit":1,"gasPrice":1,"ttl":1,"creationTime":1},',
    ],
    ['payload', '"payload":{"exec":{"code":"(+ 1 2)","data":{}}},'],
  ])('should throw when the command has %s twice', (key, first) => {
    const original = buildLockCommand(lockParams);
    const cmd = original.replace(`"${key}":`, `${first}"${key}":`);
    expect(cmd).not.toEqual(original);
    expect(JSON.parse(cmd)).toEqual(JSON.parse(original));

    expect(() => verifyLockCommand(cmd, expected, now)).toThrow();
  });

  /**
   * @target verifyLockCommand should throw when the creation time or the
   * nonce of the command is not acceptable
   * @dependencies
   * @scenario
   * - build the command of the expected lock with a creation time far in
   *   the past or in the future, one that is not an integer, and with a
   *   nonce of another kind
   * - run test for each
   * @expected
   * - it should throw
   */
  it.each([
    ['a creation time long ago', { creationTime: creationTime - 3600 }],
    ['a creation time in the future', { creationTime: creationTime + 3600 }],
    ['a creation time that is not an integer', { creationTime: creationTime + 0.5 }],
    ['a nonce of another kind', { nonce: 'something-else' }],
    ['a nonce with text after it', { nonce: `${nonce} x` }],
  ])('should throw for %s', (_description, change) => {
    const cmd = buildLockCommand({ ...lockParams, ...change });

    expect(() => verifyLockCommand(cmd, expected, now)).toThrow();
  });
});

describe('readWalletSignature', () => {
  /**
   * @target readWalletSignature should read the signature from the answer
   * shapes of different wallets
   * @dependencies
   * @scenario
   * - sign a lock with the test key
   * - run test for each shape of answer
   * @expected
   * - it should return the lock with that one signature
   */
  it.each([
    [
      'the standard quicksign shape',
      (cmd: string, hash: string, sig: string) => ({
        responses: [
          {
            commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: sig }] },
            outcome: { result: 'success', hash: hash },
          },
        ],
      }),
    ],
    [
      'the eckoWALLET shape',
      (cmd: string, hash: string, sig: string) => ({
        status: 'success',
        quickSignData: [
          {
            commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: sig }] },
            outcome: { result: 'success', hash: hash },
          },
        ],
      }),
    ],
    [
      'the Linx shape',
      (cmd: string, hash: string, sig: string) => ({
        status: 'success',
        results: [
          {
            commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: sig }] },
            outcome: { result: 'success', hash: hash },
          },
        ],
      }),
    ],
    [
      'a signed command',
      (cmd: string, hash: string, sig: string) => ({ cmd: cmd, hash: hash, sigs: [{ sig: sig }] }),
    ],
    [
      'a signed command with a map of signatures',
      (cmd: string, hash: string, sig: string) => ({
        cmd: cmd,
        hash: hash,
        sigs: { [publicKey]: sig },
      }),
    ],
    [
      'an answer given as text',
      (cmd: string, hash: string, sig: string) =>
        JSON.stringify({ cmd: cmd, hash: hash, sigs: [{ sig: sig.toUpperCase() }] }),
    ],
  ])('should read the signature from %s', (_description, shape) => {
    const unsigned = unsignedLock();
    const sig = signCommand(unsigned.cmd);

    const result = readWalletSignature(unsigned, shape(unsigned.cmd, unsigned.hash, sig));

    expect(result).toEqual({ cmd: unsigned.cmd, hash: unsigned.hash, sigs: [{ sig: sig }] });
  });

  /**
   * @target readWalletSignature should throw when the answer is not a
   * valid signature of the connected key over the lock
   * @dependencies
   * @scenario
   * - sign a lock with the test key
   * - run test for each wrong answer
   * @expected
   * - it should throw
   */
  it.each([
    [
      'a signature of another key',
      (cmd: string, hash: string) => ({
        cmd: cmd,
        hash: hash,
        sigs: [{ sig: signCommand(cmd, new Uint8Array(32).fill(9)) }],
      }),
    ],
    [
      'a signature over another command',
      (cmd: string, hash: string) => ({
        cmd: cmd,
        hash: hash,
        sigs: [{ sig: signCommand(`${cmd} `) }],
      }),
    ],
    [
      'another command with a valid signature of the lock',
      (cmd: string, hash: string) => ({
        cmd: cmd.replace('2.5', '2.6'),
        hash: hash,
        sigs: [{ sig: signCommand(cmd) }],
      }),
    ],
    [
      'a signature labelled with another key',
      (cmd: string, hash: string) => ({
        cmd: cmd,
        hash: hash,
        sigs: [{ pubKey: 'ab'.repeat(32), sig: signCommand(cmd) }],
      }),
    ],
    [
      'a failed outcome next to a signature',
      (cmd: string, hash: string) => ({
        responses: [
          {
            commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: signCommand(cmd) }] },
            outcome: { result: 'failure', msg: 'no', hash: hash },
          },
        ],
      }),
    ],
    ['a refusal', () => ({ status: 'fail', message: 'Rejected by user' })],
    ['no signature', (cmd: string) => ({ cmd: cmd, sigs: [{ pubKey: publicKey, sig: null }] })],
    ['nothing', () => undefined],
  ])('should throw for %s', (_description, shape) => {
    const unsigned = unsignedLock();

    expect(() => readWalletSignature(unsigned, shape(unsigned.cmd, unsigned.hash))).toThrow();
  });

  /**
   * @target readWalletSignature should not rely on a hash the wallet
   * returns
   * @dependencies
   * @scenario
   * - sign a lock with the test key
   * - run test with an answer whose hash is not the hash of its command
   * @expected
   * - it should return the lock with its own hash
   */
  it('should not rely on a hash the wallet returns', () => {
    const unsigned = unsignedLock();
    const sig = signCommand(unsigned.cmd);

    const result = readWalletSignature(unsigned, {
      cmd: unsigned.cmd,
      hash: nodeCommand.hash,
      sigs: [{ sig: sig }],
    });

    expect(result).toEqual({ cmd: unsigned.cmd, hash: unsigned.hash, sigs: [{ sig: sig }] });
  });

  /**
   * @target readWalletSignature should accept a command the wallet wrote
   * again when every field equals the lock
   * @dependencies
   * @scenario
   * - write the lock again with its keys in another order and spacing
   * - sign that text with the test key
   * - run test
   * @expected
   * - it should return the text the wallet signed, with the hash of that
   *   text and the signature
   */
  it('should accept a command the wallet wrote again when every field equals the lock', () => {
    const unsigned = unsignedLock();
    const parsed = JSON.parse(unsigned.cmd);
    const theirs = JSON.stringify(
      {
        nonce: parsed.nonce,
        meta: parsed.meta,
        signers: parsed.signers,
        payload: parsed.payload,
        networkId: parsed.networkId,
      },
      null,
      1,
    );
    const sig = signCommand(theirs);

    const result = readWalletSignature(unsigned, {
      status: 'success',
      results: [{ commandSigData: { cmd: theirs, sigs: [{ pubKey: publicKey, sig: sig }] } }],
    });

    expect(theirs).not.toEqual(unsigned.cmd);
    expect(isSameCommand(theirs, unsigned.cmd)).toBe(true);
    expect(result).toEqual({ cmd: theirs, hash: hashCommand(theirs), sigs: [{ sig: sig }] });
  });

  /**
   * @target readWalletSignature should throw when the command the wallet
   * wrote again differs from the lock in any field
   * @dependencies
   * @scenario
   * - change one field of the lock (amount in the code, receiver in the
   *   capability, gas price, nonce, an added signer)
   * - sign the changed text with the test key
   * - run test for each
   * @expected
   * - it should throw
   */
  it.each([
    [
      'the code',
      (c: ParsedCommand) => {
        c.payload.exec.code = c.payload.exec.code.replace('2.5', '2.6');
      },
    ],
    [
      'the target address',
      (c: ParsedCommand) => {
        c.payload.exec.data.rosen.toAddress = 'other';
      },
    ],
    [
      'a capability',
      (c: ParsedCommand) => {
        c.signers[0].clist?.[1].args.splice(2, 1, { decimal: '9.0' });
      },
    ],
    [
      'an added unrestricted signer',
      (c: ParsedCommand) => {
        c.signers.push({ pubKey: 'ab'.repeat(32) });
      },
    ],
    [
      'a dropped capability list',
      (c: ParsedCommand) => {
        c.signers[0] = { pubKey: c.signers[0].pubKey };
      },
    ],
    [
      'the gas price',
      (c: ParsedCommand) => {
        c.meta.gasPrice = 1;
      },
    ],
    [
      'the nonce',
      (c: ParsedCommand) => {
        c.nonce = 'x';
      },
    ],
  ])('should throw when the command the wallet wrote again changes %s', (_description, change) => {
    const unsigned = unsignedLock();
    const parsed: ParsedCommand = JSON.parse(unsigned.cmd);
    change(parsed);
    const theirs = JSON.stringify(parsed);

    expect(() =>
      readWalletSignature(unsigned, {
        cmd: theirs,
        sigs: [{ pubKey: publicKey, sig: signCommand(theirs) }],
      }),
    ).toThrow();
  });

  /**
   * @target readWalletSignature should throw when the command the wallet
   * wrote again has a field twice
   * @dependencies
   * @scenario
   * - write the lock again with a second `code` field in front of the
   *   real one (a node would run the first, JSON.parse returns the last,
   *   so every parsed field still equals the lock)
   * - sign that text with the test key
   * - run test
   * @expected
   * - it should throw
   */
  it('should throw when the command the wallet wrote again has a field twice', () => {
    const unsigned = unsignedLock();
    const theirs = unsigned.cmd.replace('"code":', '"code":"(+ 1 2)","code":');
    expect(JSON.parse(theirs)).toEqual(JSON.parse(unsigned.cmd));
    expect(hasUniqueJsonKeys(theirs)).toBe(false);
    expect(hasUniqueJsonKeys(unsigned.cmd)).toBe(true);

    expect(() =>
      readWalletSignature(unsigned, {
        cmd: theirs,
        sigs: [{ pubKey: publicKey, sig: signCommand(theirs) }],
      }),
    ).toThrow();
  });

  /**
   * @target readWalletSignature should throw when the lock that was sent
   * to the wallet has a field twice
   * @dependencies
   * @scenario
   * - make a lock whose command has a second `code` field, with the hash
   *   of that text
   * - sign that text with the test key
   * - run test
   * @expected
   * - it should throw, whatever the wallet answered
   */
  it('should throw when the lock that was sent to the wallet has a field twice', () => {
    const cmd = unsignedLock().cmd.replace('"code":', '"code":"(+ 1 2)","code":');
    const unsigned = { cmd: cmd, hash: hashCommand(cmd), publicKey: publicKey };

    expect(() =>
      readWalletSignature(unsigned, {
        cmd: cmd,
        hash: unsigned.hash,
        sigs: [{ pubKey: publicKey, sig: signCommand(cmd) }],
      }),
    ).toThrow('the lock has a field twice');
  });

  /**
   * @target readWalletSignature should throw when the hash of the lock
   * does not belong to its command
   * @dependencies
   * @scenario
   * - run test with a lock whose hash was changed
   * @expected
   * - it should throw
   */
  it('should throw when the hash of the lock does not belong to its command', () => {
    const unsigned = unsignedLock();
    const sig = signCommand(unsigned.cmd);

    expect(() =>
      readWalletSignature(
        { ...unsigned, hash: nodeCommand.hash },
        { cmd: unsigned.cmd, sigs: [{ sig: sig }] },
      ),
    ).toThrow();
  });
});
