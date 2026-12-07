import { KadenaEvent } from '../../../lib/getRosenData/kadena/types';
import {
  getExecData,
  parseRosenData,
  getExecPayload,
  hasUniqueJsonKeys,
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

  it.each([-1, 1.5, NaN, Infinity, 256])(
    'rejects invalid token precision (%s)',
    (decimals) => {
      expect(() => toSmallestUnit('1.5', decimals)).toThrow(
        'invalid decimal precision',
      );
    },
  );

  it('accepts the maximum supported Pact decimal precision', () => {
    expect(toSmallestUnit('1', 255)).toBe(10n ** 255n);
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

  it.each([
    { to: '' },
    { to: ' ' },
    { toAddress: '' },
    { toAddress: '\t' },
    { toAddress: null },
    { networkFee: 1 },
    { bridgeFee: '1.5' },
  ])('rejects invalid Rosen data (%j)', (change) => {
    expect(
      parseRosenData({
        to: 'ergo',
        toAddress: 'address',
        networkFee: '1',
        bridgeFee: '0',
        ...change,
      }),
    ).toBeUndefined();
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
  const event: KadenaEvent = testData.transactions.kdaLock.events[0];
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

  it('accepts an integer amount with an integer tag', () => {
    const [sender, receiver] = event.params;
    expect(
      parseTransferEvent({ ...event, params: [sender, receiver, { int: '1' }] })
        ?.amount,
    ).toBe('1');
  });

  it('rejects a fractional amount with an integer tag', () => {
    const [sender, receiver] = event.params;
    expect(
      parseTransferEvent({
        ...event,
        params: [sender, receiver, { int: '1.5' }],
      }),
    ).toBeUndefined();
  });

  it.each([
    { params: null },
    { params: { length: 3 } },
    { module: null },
    { module: { name: 'coin', namespace: 2 } },
    { moduleHash: undefined },
  ])('returns undefined for a malformed event (%j)', (change) => {
    expect(
      parseTransferEvent({ ...event, ...change } as KadenaEvent),
    ).toBeUndefined();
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

describe('hasUniqueJsonKeys', () => {
  it('enforces the depth limit for nested arrays with a value', () => {
    const nestedArray = (depth: number) =>
      '['.repeat(depth) + '0' + ']'.repeat(depth);
    expect(hasUniqueJsonKeys(nestedArray(32))).toBe(true);
    expect(hasUniqueJsonKeys(nestedArray(33))).toBe(false);
  });
  /**
   * @target `hasUniqueJsonKeys` should accept JSON in which no object
   * repeats a key
   * @dependencies
   * @scenario
   * - run test for each text
   * @expected
   * - it should return true
   */
  it.each([
    ['{}'],
    ['[]'],
    ['"text"'],
    ['-1.5e-7'],
    ['null'],
    [' { "a" : 1 , "b" : [ true , false , null , { "a" : "x" } ] } '],
    // the same key in two different objects is not a repeat
    ['{"a":{"k":1},"b":{"k":2},"c":[{"k":3},{"k":4}]}'],
    ['{"a":"\\"a\\":1,\\"a\\":2"}'],
    ['{"":1," ":2}'],
    [testData.transactions.kdaLock.cmd],
    [testData.transactions.tokenLock.cmd],
  ])('should accept JSON in which no object repeats a key (%#)', (text) => {
    expect(hasUniqueJsonKeys(text)).toBe(true);
  });

  /**
   * @target `hasUniqueJsonKeys` should refuse JSON in which an object has
   * the same key twice, at any depth and however the key is written
   * @dependencies
   * @scenario
   * - run test for each text
   * @expected
   * - it should return false
   */
  it.each([
    ['{"a":1,"a":2}'],
    ['{"a":1,"a":1}'],
    ['{"a":1,"b":2,"a":3}'],
    ['{"x":{"a":1,"a":2}}'],
    ['[{"x":[{"a":1,"a":2}]}]'],
    // the same key written with an escape
    ['{"code":1,"\\u0063ode":2}'],
    ['{"a/b":1,"a\\/b":2}'],
    ['{"":1,"":2}'],
  ])(
    'should refuse JSON in which an object has the same key twice (%#)',
    (text) => {
      expect(hasUniqueJsonKeys(text)).toBe(false);
    },
  );

  /**
   * @target `hasUniqueJsonKeys` should refuse text that is not exactly one
   * JSON value
   * @dependencies
   * @scenario
   * - run test for each text
   * @expected
   * - it should return false
   */
  it.each([
    [''],
    ['{'],
    ['{"a":1,}'],
    ['{"a" 1}'],
    ['{a:1}'],
    ["{'a':1}"],
    ['{"a":1} {"a":2}'],
    ['{"a":1}x'],
    ['[1,]'],
    ['{"a":01}'],
    ['{"a":"\n"}'],
    ['{"a":"\\x"}'],
    ['{"a":NaN}'],
    ['['.repeat(40) + ']'.repeat(40)],
  ])('should refuse text that is not exactly one JSON value (%#)', (text) => {
    expect(hasUniqueJsonKeys(text)).toBe(false);
  });
});

describe('getExecPayload', () => {
  const lock = JSON.parse(testData.transactions.kdaLock.cmd);

  it.each([{ code: 42 }, { code: null }, { data: null }, { data: [] }])(
    'rejects invalid field types in an otherwise valid exec command (%j)',
    (fields) => {
      expect(
        getExecPayload(
          JSON.stringify({
            ...lock,
            payload: { exec: { ...lock.payload.exec, ...fields } },
          }),
        ),
      ).toBeUndefined();
    },
  );

  /**
   * @target `getExecPayload` should return the code and the data of an
   * exec command of the known shape
   * @dependencies
   * @scenario
   * - run test with a real lock command, and with the same command with
   *   an empty list of verifiers
   * @expected
   * - it should return the code and data of the command
   */
  it('should return the code and the data of an exec command of the known shape', () => {
    const expected = {
      code: lock.payload.exec.code,
      data: lock.payload.exec.data,
    };

    expect(getExecPayload(testData.transactions.kdaLock.cmd)).toEqual(expected);
    expect(getExecPayload(JSON.stringify({ ...lock, verifiers: [] }))).toEqual(
      expected,
    );
  });

  /**
   * @target `getExecPayload` should return undefined for a command whose
   * meaning could depend on who parses it
   * @dependencies
   * @scenario
   * - run test for each changed command
   * @expected
   * - it should return undefined
   */
  it.each([
    [
      'a payload with exec and cont',
      {
        ...lock,
        payload: {
          ...lock.payload,
          cont: {
            pactId: 'x',
            step: 1,
            rollback: false,
            data: {},
            proof: null,
          },
        },
      },
    ],
    [
      'a payload with an unknown field',
      { ...lock, payload: { ...lock.payload, extra: 1 } },
    ],
    [
      'an exec payload with an unknown field',
      { ...lock, payload: { exec: { ...lock.payload.exec, code2: 'x' } } },
    ],
    [
      'an exec payload without data',
      { ...lock, payload: { exec: { code: lock.payload.exec.code } } },
    ],
    ['an unknown field at the top level', { ...lock, extra: 1 }],
    [
      'a missing field at the top level',
      {
        networkId: lock.networkId,
        payload: lock.payload,
        signers: lock.signers,
        meta: lock.meta,
      },
    ],
    [
      'verifier plugins',
      { ...lock, verifiers: [{ name: 'x', proof: 'y', clist: [] }] },
    ],
    ['verifiers that are not a list', { ...lock, verifiers: {} }],
    [
      'a continuation',
      {
        ...lock,
        payload: {
          cont: {
            pactId: 'x',
            step: 1,
            rollback: false,
            data: {},
            proof: null,
          },
        },
      },
    ],
  ])(
    'should return undefined for a command with %s',
    (_description, command) => {
      expect(getExecPayload(JSON.stringify(command))).toBeUndefined();
    },
  );

  /**
   * @target `getExecPayload` should return undefined for a command in
   * which a key is repeated anywhere
   * @dependencies
   * @scenario
   * - repeat a key of a real lock command in the exec payload, in the
   *   Rosen data, in the meta data and at the top level
   * - run test for each
   * @expected
   * - it should return undefined
   */
  it.each([
    ['"code":', '"code":"(+ 1 2)","code":'],
    ['"code":', '"\\u0063ode":"(+ 1 2)","code":'],
    ['"toAddress":', '"toAddress":"other","toAddress":'],
    ['"chainId":', '"chainId":"1","chainId":'],
    [
      '"payload":',
      '"payload":{"exec":{"code":"(+ 1 2)","data":{}}},"payload":',
    ],
    ['"data":', '"data":{},"data":'],
  ])('should return undefined when %s is repeated', (key, repeated) => {
    const cmd = testData.transactions.kdaLock.cmd.replace(key, repeated);

    expect(cmd).not.toEqual(testData.transactions.kdaLock.cmd);
    expect(() => JSON.parse(cmd)).not.toThrow();
    expect(getExecPayload(cmd)).toBeUndefined();
  });
});
