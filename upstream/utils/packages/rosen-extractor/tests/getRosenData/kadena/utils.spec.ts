import {
  getExecData,
  parseRosenData,
  parseLockCode,
  parseTransferEvent,
  toSmallestUnit,
} from '../../../lib/getRosenData/kadena/utils';
import * as testData from './testData';

describe('toSmallestUnit', () => {
  /**
   * @target `toSmallestUnit` should convert amounts exactly
   * @dependencies
   * @scenario
   * - run test for each amount
   * - check returned value
   * @expected
   * - it should be the amount in the smallest unit
   */
  it.each([
    ['125.5', 12, 125500000000000n],
    ['6000.123456789012', 12, 6000123456789012n],
    ['0.000000000001', 12, 1n],
    ['1499090.354508001816', 18, 1499090354508001816000000n],
    ['2116', 12, 2116000000000000n],
    ['1.500000', 2, 150n],
    ['7', 0, 7n],
    ['0', 12, 0n],
  ])('should convert amounts exactly (%s)', (amount, decimals, expected) => {
    expect(toSmallestUnit(amount, decimals)).toEqual(expected);
  });

  /**
   * @target `toSmallestUnit` should throw error when amount is not
   * representable
   * @dependencies
   * @scenario
   * - run test for each amount and expect exception thrown
   * @expected
   * - it should throw Error
   */
  it.each([
    ['0.0000000000001', 12],
    ['1.5', 0],
    ['-1', 12],
    ['1e-6', 12],
    ['1.', 12],
    ['.5', 12],
    ['', 12],
  ])(
    'should throw error when amount is not representable (%s)',
    (amount, decimals) => {
      expect(() => {
        toSmallestUnit(amount, decimals);
      }).toThrow(Error);
    },
  );
});

describe('parseRosenData', () => {
  /**
   * @target `parseRosenData` should parse valid rosen data successfully
   * @dependencies
   * @scenario
   * - run test
   * - check returned value
   * @expected
   * - it should be the rosen data
   */
  it('should parse valid rosen data successfully', () => {
    const result = parseRosenData({
      to: 'ergo',
      toAddress: 'address',
      networkFee: '1000000',
      bridgeFee: '0',
    });

    expect(result).toEqual({
      toChain: 'ergo',
      toAddress: 'address',
      networkFee: '1000000',
      bridgeFee: '0',
    });
  });

  /**
   * @target `parseRosenData` should return undefined when data is missing
   * @dependencies
   * @scenario
   * - run test with undefined and null
   * - check returned value
   * @expected
   * - it should return undefined
   */
  it('should return undefined when data is missing', () => {
    expect(parseRosenData(undefined)).toBeUndefined();
    expect(parseRosenData(null)).toBeUndefined();
  });
});

describe('getExecData', () => {
  /**
   * @target `getExecData` should return the data of an exec command
   * @dependencies
   * @scenario
   * - run test on a real command
   * - check returned value
   * @expected
   * - it should contain the rosen data
   */
  it('should return the data of an exec command', () => {
    const result = getExecData(testData.transactions.kdaLock.cmd);

    expect(result).toHaveProperty('rosen');
  });

  /**
   * @target `getExecData` should return undefined when data is not an object
   * @dependencies
   * @scenario
   * - run test on commands with null data and without payload
   * - check returned value
   * @expected
   * - it should return undefined
   */
  it('should return undefined when data is not an object', () => {
    expect(
      getExecData(JSON.stringify({ payload: { exec: { data: null } } })),
    ).toBeUndefined();
    expect(getExecData(JSON.stringify({}))).toBeUndefined();
    expect(getExecData(JSON.stringify([]))).toBeUndefined();
  });
});

describe('parseTransferEvent', () => {
  /**
   * @target `parseTransferEvent` should parse a native transfer event and
   * a token transfer event
   * @dependencies
   * @scenario
   * - run test on real events
   * - check returned value
   * @expected
   * - module should be `coin` for the native token and the fully qualified
   *   module name for the token
   */
  it('should parse a native transfer event and a token transfer event', () => {
    const native = parseTransferEvent(testData.transactions.kdaLock.events[0]);
    const token = parseTransferEvent(testData.transactions.tokenLock.events[0]);

    expect(native).toEqual({
      module: 'coin',
      sender: testData.senderAddress,
      receiver: testData.lockAddress,
      amount: '125.5',
      moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
    });
    expect(token?.module).toEqual(
      'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC',
    );
    expect(token?.amount).toEqual('1.5');
  });
});

describe('parseLockCode', () => {
  const from = testData.senderAddress;
  const to = testData.lockAddress;

  /**
   * @target `parseLockCode` should read a single transfer or
   * transfer-create call
   * @dependencies
   * @scenario
   * - run test for each code
   * - check returned value
   * @expected
   * - it should be the module, sender, receiver and amount of the call
   */
  it.each([
    [`(coin.transfer "${from}" "${to}" 125.5)`, 'coin'],
    [`  ( coin.transfer\n  "${from}"\t"${to}"   125.5 )\n`, 'coin'],
    [
      `(coin.transfer-create "${from}" "${to}" (read-keyset "ks") 125.5)`,
      'coin',
    ],
    [`(free.some-token.transfer "${from}" "${to}" 125.5)`, 'free.some-token'],
  ])('should read a single transfer call (%s)', (code, module) => {
    expect(parseLockCode(code)).toEqual({
      module: module,
      sender: from,
      receiver: to,
      amount: '125.5',
    });
  });

  /**
   * @target `parseLockCode` should return undefined when the code is
   * anything other than a single transfer call with literal arguments
   * @dependencies
   * @scenario
   * - run test for each code
   * - check returned value
   * @expected
   * - it should return undefined
   */
  it.each([
    // a failure inside try is caught while the transfer event remains
    `(try false (coin.transfer "${from}" "${to}" 125.5))`,
    `(coin.transfer "${from}" "${to}" 125.5) (coin.transfer "${from}" "${to}" 1.0)`,
    `(coin.transfer "${from}" "${to}" 125.5) (enforce false "x")`,
    `(let ((a 1)) (coin.transfer "${from}" "${to}" 125.5))`,
    `(coin.transfer "${from}" "${to}" 125.5) ; note`,
    `;; (coin.transfer "${from}" "${to}" 125.5)`,
    `(coin.transfer-create "${from}" "${to}" 125.5)`,
    `(coin.transfer "${from}" "${to}" (read-keyset "ks") 125.5)`,
    `(coin.transfer-create "${from}" "${to}" (keyset-ref-guard "ks") 125.5)`,
    `(coin.transfer "${from}" "${to}" (+ 100.0 25.5))`,
    `(coin.transfer "${from}" "${to}" 125)`,
    `(coin.transfer "${from}" "${to}" -125.5)`,
    `(coin.transfer "${from}" (read-msg "to") 125.5)`,
    `(coin.transfer "a\\"b" "${to}" 125.5)`,
    `(coin.transfer-crosschain "${from}" "${to}" (read-keyset "ks") "3" 125.5)`,
    `(coin.rotate "${from}" (read-keyset "ks"))`,
    `(a.b.c.transfer "${from}" "${to}" 125.5)`,
    '',
  ])('should return undefined for any other code (%s)', (code) => {
    expect(parseLockCode(code)).toBeUndefined();
  });

  /**
   * @target `parseLockCode` should return undefined when the code is not
   * text
   * @dependencies
   * @scenario
   * - run test with a number, an object and undefined
   * @expected
   * - it should return undefined
   */
  it('should return undefined when the code is not text', () => {
    expect(parseLockCode(1)).toBeUndefined();
    expect(parseLockCode({ code: 'x' })).toBeUndefined();
    expect(parseLockCode(undefined)).toBeUndefined();
  });
});
