import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';
import Axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RosenChainToken, type RosenTokens, TokenMap } from '@rosen-bridge/tokens';

import { buildLockCommand, hashCommand } from '../../src/command';
import {
  generateLockTx,
  getBalance,
  getHeight,
  getMaxTransferCreator,
  submitTransaction,
} from '../../src/utils';
import {
  EXTRACTOR_LOCK_CODE_REGEX,
  ergoAddress,
  fromAddress,
  lockAddress,
  lockParams,
  publicKey,
  secretKey,
  tokens,
} from './testData';

vi.mock('axios');

const API = 'https://node.example/chainweb/0.0/mainnet01';
const PACT_API = `${API}/chain/2/pact/api/v1`;

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const signCommand = (cmd: string): string =>
  toHex(ed25519.sign(blake2b(new TextEncoder().encode(cmd), { dkLen: 32 }), secretKey));

const getTokenMap = async (): Promise<TokenMap> => {
  const tokenMap = new TokenMap();
  await tokenMap.updateConfigByJson(tokens as unknown as RosenTokens);
  return tokenMap;
};

const kda = tokens[0].kadena as unknown as RosenChainToken;
const testToken = tokens[1].kadena as unknown as RosenChainToken;

const signedLock = () => {
  const cmd = buildLockCommand(lockParams);
  return {
    cmd: cmd,
    hash: hashCommand(cmd),
    sigs: [{ sig: signCommand(cmd) }] as [{ sig: string }],
  };
};

beforeEach(() => {
  vi.stubEnv('KADENA_CHAINWEB_API', `${API}/`);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(1796151422 * 1000));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('getHeight', () => {
  /**
   * @target getHeight should return the height of the bridge chain in the
   * current cut
   * @dependencies
   * - axios
   * @scenario
   * - mock the cut of a node
   * - run test
   * @expected
   * - it should ask the cut endpoint
   * - it should return the height of chain 2
   */
  it('should return the height of the bridge chain in the current cut', async () => {
    vi.mocked(Axios.get).mockResolvedValue({
      data: { hashes: { '1': { height: 7460001 }, '2': { height: 7460586 } } },
    });

    const result = await getHeight();

    expect(Axios.get).toHaveBeenCalledWith(`${API}/cut`);
    expect(result).toEqual(7460586);
  });

  /**
   * @target getHeight should throw when the node is not configured
   * @dependencies
   * @scenario
   * - remove the node setting
   * - run test
   * @expected
   * - it should throw
   */
  it('should throw when the node is not configured', async () => {
    vi.stubEnv('KADENA_CHAINWEB_API', '');

    await expect(getHeight()).rejects.toThrow('KADENA_CHAINWEB_API is not configured');
  });
});

describe('getBalance', () => {
  /**
   * @target getBalance should return the exact balance in the smallest
   * unit of the token
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that answers the read with the balance as text
   * - run test
   * @expected
   * - the read should be sent to the local endpoint of the bridge chain
   *   without being a transaction
   * - the code should ask for the balance of the account in the module
   * - every digit of the balance should be kept
   */
  it('should return the exact balance in the smallest unit of the token', async () => {
    vi.mocked(Axios.post).mockResolvedValue({
      data: { result: { status: 'success', data: '1234567.123456789012' } },
    });

    const result = await getBalance(fromAddress, kda);

    const [url, body] = vi.mocked(Axios.post).mock.calls[0] as [string, { cmd: string }];
    expect(url).toEqual(`${PACT_API}/local?preflight=false&signatureVerification=false`);
    expect(JSON.parse(body.cmd).payload.exec.code).toEqual(
      `(format "{}" [(try -1.0 (coin.get-balance "${fromAddress}"))])`,
    );
    expect(result).toEqual(1234567123456789012n);
  });

  /**
   * @target getBalance should read a token from its own module
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that answers the read
   * - run test with a token
   * @expected
   * - the code should call the module of the token
   * - the balance should be in the decimals of the token
   */
  it('should read a token from its own module', async () => {
    vi.mocked(Axios.post).mockResolvedValue({
      data: { result: { status: 'success', data: '15.5' } },
    });

    const result = await getBalance(fromAddress, testToken);

    const [, body] = vi.mocked(Axios.post).mock.calls[0] as [string, { cmd: string }];
    expect(JSON.parse(body.cmd).payload.exec.code).toContain('(free.rosen-test-token.get-balance ');
    expect(result).toEqual(1550n);
  });

  /**
   * @target getBalance should return zero for an account that does not
   * exist on the bridge chain
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that answers with the fallback value of the read
   * - run test
   * @expected
   * - it should return zero
   */
  it('should return zero for an account that does not exist on the bridge chain', async () => {
    vi.mocked(Axios.post).mockResolvedValue({
      data: { result: { status: 'success', data: '-1.0' } },
    });

    expect(await getBalance(fromAddress, kda)).toEqual(0n);
  });

  /**
   * @target getBalance should throw when the node cannot run the read
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that fails the read
   * - run test
   * @expected
   * - it should throw
   */
  it('should throw when the node cannot run the read', async () => {
    vi.mocked(Axios.post).mockResolvedValue({
      data: { result: { status: 'failure', error: { message: 'Cannot resolve module' } } },
    });

    await expect(getBalance(fromAddress, testToken)).rejects.toThrow('Cannot resolve module');
  });
});

describe('generateLockTx', () => {
  /**
   * @target generateLockTx should build a lock that the Rosen extractor
   * accepts, with the amount in the decimals of Kadena
   * @dependencies
   * @scenario
   * - run test with 2.5 KDA counted in the 9 decimals used inside the
   *   bridge
   * @expected
   * - the code should transfer exactly 2.5 KDA to the bridge wallet
   * - the code should match the rule of the extractor
   * - the data should hold the Rosen request
   * - the hash should belong to the command
   * - the command should be made for the wallet's key and current time
   */
  it('should build a lock that the Rosen extractor accepts', async () => {
    const result = await generateLockTx(getTokenMap)({
      amount: 2500000000n,
      bridgeFee: 3000000n,
      fromAddress: fromAddress,
      lockAddress: lockAddress,
      networkFee: 1000000n,
      publicKey: publicKey,
      toAddress: ergoAddress,
      toChain: 'ergo',
      token: kda,
    });

    const command = JSON.parse(result.cmd);
    expect(command.payload.exec.code).toEqual(
      `(coin.transfer "${fromAddress}" "${lockAddress}" 2.5)`,
    );
    expect(EXTRACTOR_LOCK_CODE_REGEX.test(command.payload.exec.code)).toBe(true);
    expect(command.payload.exec.data).toEqual({
      rosen: {
        to: 'ergo',
        toAddress: ergoAddress,
        networkFee: '1000000',
        bridgeFee: '3000000',
      },
    });
    expect(command.networkId).toEqual('mainnet01');
    expect(command.meta.chainId).toEqual('2');
    expect(command.meta.creationTime).toEqual(1796151422 - 60);
    expect(command.signers).toHaveLength(1);
    expect(result.hash).toEqual(hashCommand(result.cmd));
    expect(result.publicKey).toEqual(publicKey);
  });

  /**
   * @target generateLockTx should use the configured network and chain
   * @dependencies
   * @scenario
   * - set another network and chain
   * - run test with a token
   * @expected
   * - the command should be for that network and chain
   * - the code should call the module of the token
   */
  it('should use the configured network and chain', async () => {
    vi.stubEnv('KADENA_NETWORK_ID', 'development');
    vi.stubEnv('KADENA_CHAIN_ID', '0');

    const result = await generateLockTx(getTokenMap)({
      amount: 1000n,
      bridgeFee: 1n,
      fromAddress: fromAddress,
      lockAddress: lockAddress,
      networkFee: 1n,
      publicKey: publicKey,
      toAddress: ergoAddress,
      toChain: 'ergo',
      token: testToken,
    });

    const command = JSON.parse(result.cmd);
    expect(command.networkId).toEqual('development');
    expect(command.meta.chainId).toEqual('0');
    expect(command.payload.exec.code).toEqual(
      `(free.rosen-test-token.transfer "${fromAddress}" "${lockAddress}" 10.0)`,
    );
  });
});

describe('submitTransaction', () => {
  /**
   * @target submitTransaction should send a lock only after the node ran
   * it successfully without sending
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that accepts the trial run and the lock
   * - run test
   * @expected
   * - the first call should be the trial run with the signed lock
   * - the second call should send the same lock
   * - it should return the request key
   */
  it('should send a lock only after the node ran it successfully', async () => {
    const signed = signedLock();
    vi.mocked(Axios.post)
      .mockResolvedValueOnce({
        status: 200,
        data: { preflightResult: { result: { status: 'success' } }, preflightWarnings: [] },
      })
      .mockResolvedValueOnce({ status: 200, data: { requestKeys: [signed.hash] } });

    const result = await submitTransaction(signed);

    const calls = vi.mocked(Axios.post).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toEqual(`${PACT_API}/local?preflight=true`);
    expect(calls[0][1]).toEqual(signed);
    expect(calls[1][0]).toEqual(`${PACT_API}/send`);
    expect(calls[1][1]).toEqual({ cmds: [signed] });
    expect(result).toEqual(signed.hash);
  });

  /**
   * @target submitTransaction should not send a lock that would fail
   * @dependencies
   * - axios
   * @scenario
   * - mock a node whose trial run fails for lack of funds
   * - run test
   * @expected
   * - it should throw with the reason of the node
   * - nothing should be sent
   */
  it('should not send a lock that would fail', async () => {
    vi.mocked(Axios.post).mockResolvedValueOnce({
      status: 200,
      data: {
        preflightResult: {
          result: { status: 'failure', error: { message: 'Insufficient funds' } },
        },
        preflightWarnings: [],
      },
    });

    await expect(submitTransaction(signedLock())).rejects.toThrow(
      'the lock would fail: Insufficient funds',
    );
    expect(Axios.post).toHaveBeenCalledTimes(1);
  });

  /**
   * @target submitTransaction should not send a lock the node refuses to
   * try
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that answers the trial run with an error status
   * - run test
   * @expected
   * - it should throw with the text of the node
   * - nothing should be sent
   */
  it('should not send a lock the node refuses to try', async () => {
    vi.mocked(Axios.post).mockResolvedValueOnce({
      status: 400,
      data: 'Metadata validation failed: ["The signature at position 0 is invalid"]',
    });

    await expect(submitTransaction(signedLock())).rejects.toThrow('Metadata validation failed');
    expect(Axios.post).toHaveBeenCalledTimes(1);
  });

  /**
   * @target submitTransaction should throw when the node does not accept
   * the lock
   * @dependencies
   * - axios
   * @scenario
   * - mock a node that passes the trial run and refuses the lock
   * - run test
   * @expected
   * - it should throw
   */
  it('should throw when the node does not accept the lock', async () => {
    vi.mocked(Axios.post)
      .mockResolvedValueOnce({
        status: 200,
        data: { preflightResult: { result: { status: 'success' } }, preflightWarnings: [] },
      })
      .mockResolvedValueOnce({ status: 400, data: 'Transaction already exists on chain' });

    await expect(submitTransaction(signedLock())).rejects.toThrow('already exists');
  });

  /**
   * @target submitTransaction should not contact the node for a lock that
   * is not validly signed
   * @dependencies
   * - axios
   * @scenario
   * - run test with a wrong hash, a wrong signature and two signatures
   * @expected
   * - each should throw
   * - the node should not be contacted
   */
  it('should not contact the node for a lock that is not validly signed', async () => {
    const signed = signedLock();

    await expect(submitTransaction({ ...signed, hash: hashCommand('x') })).rejects.toThrow();
    await expect(
      submitTransaction({ ...signed, sigs: [{ sig: signCommand(`${signed.cmd} `) }] }),
    ).rejects.toThrow();
    await expect(
      submitTransaction({
        ...signed,
        sigs: [signed.sigs[0], signed.sigs[0]] as unknown as [{ sig: string }],
      }),
    ).rejects.toThrow();
    expect(Axios.post).not.toHaveBeenCalled();
  });
});

describe('getMaxTransferCreator', () => {
  /**
   * @target getMaxTransferCreator should keep the highest possible gas
   * cost back for KDA only
   * @dependencies
   * @scenario
   * - run test with a KDA balance, a token balance and a KDA balance
   *   smaller than the gas cost
   * @expected
   * - KDA should be the balance less 0.000025 KDA (25000 with 9 decimals)
   * - a token should be the whole balance
   * - a balance below the gas cost should give zero
   */
  it('should keep the highest possible gas cost back for KDA only', async () => {
    const getMaxTransfer = getMaxTransferCreator(getTokenMap);

    expect(await getMaxTransfer({ balance: 5000000000n, isNative: true })).toEqual(4999975000n);
    expect(await getMaxTransfer({ balance: 1550n, isNative: false })).toEqual(1550n);
    expect(await getMaxTransfer({ balance: 10n, isNative: true })).toEqual(0n);
  });
});
