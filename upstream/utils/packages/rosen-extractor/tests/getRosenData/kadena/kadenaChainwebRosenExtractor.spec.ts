import { TokenMap } from '@rosen-bridge/tokens';

import { KadenaChainwebRosenExtractor } from '../../../lib';
import { KadenaChainwebTransaction } from '../../../lib/getRosenData/kadena/types';
import TestUtils from '../testUtils';
import * as testData from './testData';

/**
 * returns a copy of a transaction with changed rosen data in its command
 * @param transaction
 * @param change
 */
const withRosenData = (
  transaction: KadenaChainwebTransaction,
  change: (rosen: Record<string, unknown>) => unknown,
): KadenaChainwebTransaction => {
  const cmd = JSON.parse(transaction.cmd);
  cmd.payload.exec.data.rosen = change(cmd.payload.exec.data.rosen);
  return { ...transaction, cmd: JSON.stringify(cmd) };
};

/**
 * returns a copy of a transaction with changed code in its command
 * @param transaction
 * @param change
 */
const withCode = (
  transaction: KadenaChainwebTransaction,
  change: (code: string) => unknown,
): KadenaChainwebTransaction => {
  const cmd = JSON.parse(transaction.cmd);
  cmd.payload.exec.code = change(cmd.payload.exec.code);
  return { ...transaction, cmd: JSON.stringify(cmd) };
};

describe('KadenaChainwebRosenExtractor', () => {
  const tokenMap = new TokenMap();
  let extractor: KadenaChainwebRosenExtractor;
  const transactions = testData.transactions as Record<
    string,
    KadenaChainwebTransaction
  >;

  beforeAll(async () => {
    await tokenMap.updateConfigByJson(TestUtils.tokens);
    extractor = new KadenaChainwebRosenExtractor(
      testData.lockAddress,
      tokenMap,
    );
  });

  describe('get', () => {
    /**
     * @target `KadenaChainwebRosenExtractor.get` should extract rosenData
     * from KDA locking tx successfully
     * @dependencies
     * @scenario
     * - mock a valid KDA lock transaction
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be correct
     * - amount should be wrapped to the significant decimals of the token
     */
    it('should extract rosenData from KDA locking tx successfully', () => {
      const result = extractor.get(transactions.kdaLock);

      expect(result).toStrictEqual(testData.rosenData.kdaLock);
    });

    /**
     * @target `KadenaChainwebRosenExtractor.get` should extract rosenData
     * from token locking tx successfully
     * @dependencies
     * @scenario
     * - mock a valid token lock transaction
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be correct
     * - source token id should be the fully qualified module name
     */
    it('should extract rosenData from token locking tx successfully', () => {
      const result = extractor.get(transactions.tokenLock);

      expect(result).toStrictEqual(testData.rosenData.tokenLock);
    });

    it.each([
      ['10000.123456789', '10000123456789'],
      ['0.000000001000', '1'],
      ['0.000000001001', undefined],
    ])('enforces exact bridge precision for %s KDA', (amount, expected) => {
      const lock = transactions.kdaLock;
      const transaction = withCode(lock, (code) =>
        code.replace('125.5', amount),
      );
      const [transferEvent, ...otherEvents] = lock.events;
      const [sender, receiver] = transferEvent.params;
      transaction.events = [
        { ...transferEvent, params: [sender, receiver, { decimal: amount }] },
        ...otherEvents,
      ];

      expect(extractor.get(transaction)?.amount).toBe(expected);
    });

    it.each(['kdaLock16Digits', 'kdaLockSmallestUnit'])(
      'rejects a deposit that would be rounded up (%s)',
      (key) => {
        expect(extractor.get(transactions[key])).toBeUndefined();
      },
    );

    /**
     * @target `KadenaChainwebRosenExtractor.get` should return undefined
     * when receiver address is not valid on the target chain
     * @dependencies
     * @scenario
     * - mock a lock transaction with an invalid target address
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when receiver address is not valid on the target chain', () => {
      const transaction = withRosenData(transactions.kdaLock, (rosen) => ({
        ...rosen,
        toAddress: 'invalid-address',
      }));

      const result = extractor.get(transaction);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.get` should not store raw data
     * when it is turned off
     * @dependencies
     * @scenario
     * - create an extractor with storeRawData off
     * - run test
     * - check returned value
     * @expected
     * - rawData should be the placeholder text
     */
    it('should not store raw data when it is turned off', () => {
      const noRawDataExtractor = new KadenaChainwebRosenExtractor(
        testData.lockAddress,
        tokenMap,
        undefined,
        false,
      );

      const result = noRawDataExtractor.get(transactions.kdaLock);

      expect(result).toStrictEqual({
        ...testData.rosenData.kdaLock,
        rawData: 'raw-data extraction is off',
      });
    });
  });

  describe('extractData', () => {
    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return the
     * amount in the smallest unit of the token
     * @dependencies
     * @scenario
     * - mock valid KDA lock transactions (16-digit amount and 1 smallest unit)
     * - run test
     * - check returned value
     * @expected
     * - amounts should be exact, in 12 decimals
     */
    it('should return the amount in the smallest unit of the token', async () => {
      const fullPrecisionTokens = new TokenMap();
      await fullPrecisionTokens.updateConfigByJson(
        TestUtils.tokens.map((token) =>
          token.kadena?.tokenId === 'kda'
            ? { ...token, ergo: { ...token.ergo, decimals: 12 } }
            : token,
        ),
      );
      const fullPrecisionExtractor = new KadenaChainwebRosenExtractor(
        testData.lockAddress,
        fullPrecisionTokens,
      );
      const result16Digits = fullPrecisionExtractor.extractData(
        transactions.kdaLock16Digits,
      );
      const resultSmallestUnit = fullPrecisionExtractor.extractData(
        transactions.kdaLockSmallestUnit,
      );

      expect(result16Digits).toStrictEqual(
        testData.extractedData.kdaLock16Digits,
      );
      expect(resultSmallestUnit).toStrictEqual(
        testData.extractedData.kdaLockSmallestUnit,
      );
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when transaction has failed
     * @dependencies
     * @scenario
     * - mock a failed transaction with rosen data
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when transaction has failed', () => {
      const result = extractor.extractData(transactions.failed);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when a successful transfer to the lock address is marked
     * as failed
     * @dependencies
     * @scenario
     * - mock a valid lock transaction with failure status
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when a successful transfer to the lock address is marked as failed', () => {
      const result = extractor.extractData({
        ...transactions.kdaLock,
        status: 'failure',
      });

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when command has no rosen data
     * @dependencies
     * @scenario
     * - mock a transfer to the lock address without rosen data
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when command has no rosen data', () => {
      const result = extractor.extractData(transactions.noRosenData);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when rosen data is invalid
     * @dependencies
     * @scenario
     * - mock lock transactions with invalid rosen data (missing field,
     *   non-text fee, negative fee, decimal fee, not an object)
     * - run test for each
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it.each([
      [
        'missing target chain',
        (r: Record<string, unknown>) => ({ ...r, to: undefined }),
      ],
      [
        'missing target address',
        (r: Record<string, unknown>) => ({ ...r, toAddress: undefined }),
      ],
      [
        'fee as number',
        (r: Record<string, unknown>) => ({ ...r, bridgeFee: 3000000 }),
      ],
      [
        'negative fee',
        (r: Record<string, unknown>) => ({ ...r, networkFee: '-1' }),
      ],
      [
        'decimal fee',
        (r: Record<string, unknown>) => ({ ...r, networkFee: '1.5' }),
      ],
      [
        'fee with leading zero',
        (r: Record<string, unknown>) => ({ ...r, bridgeFee: '03' }),
      ],
      ['text instead of object', () => 'ergo'],
      ['list instead of object', (r: Record<string, unknown>) => [r]],
    ])(
      'should return undefined when rosen data is invalid (%s)',
      (_name, change) => {
        const transaction = withRosenData(transactions.kdaLock, change);

        const result = extractor.extractData(transaction);

        expect(result).toBeUndefined();
      },
    );

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when the transfer is not to the lock address
     * @dependencies
     * @scenario
     * - mock a transfer with rosen data to another address
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when the transfer is not to the lock address', () => {
      const result = extractor.extractData(transactions.otherReceiver);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when the transfer is inside a try
     * @dependencies
     * @scenario
     * - mock a successful transaction whose code wraps the transfer in a
     *   try and whose result still carries the transfer event to the lock
     *   address (what a node returns when the sender has no funds: found
     *   in review and reproduced on a mainnet node on 6 Dec 2026)
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when the transfer is inside a try', () => {
      const transaction = withCode(
        transactions.kdaLock,
        (code) => `(try false ${code})`,
      );

      const result = extractor.extractData(transaction);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when the command has the code field twice
     * @dependencies
     * @scenario
     * - mock a successful transaction with the transfer event to the lock
     *   address, whose command has two `code` fields: a transfer inside a
     *   try, which a node runs, and after it the plain transfer, which
     *   `JSON.parse` returns (found in review and reproduced on a mainnet
     *   node on 7 Dec 2026; the node leaves the event although nothing
     *   moved)
     * - run test with the plain transfer second, first, and second with
     *   its key written with an escape
     * - check returned value
     * @expected
     * - each should return undefined
     */
    it.each([
      [
        'second',
        (plain: string, tried: string) => `"code":${tried},"code":${plain}`,
      ],
      [
        'first',
        (plain: string, tried: string) => `"code":${plain},"code":${tried}`,
      ],
      [
        'second under an escaped key',
        (plain: string, tried: string) =>
          `"code":${tried},"\\u0063ode":${plain}`,
      ],
    ])(
      'should return undefined when the command has the code field twice, the plain transfer %s',
      (_description, fields) => {
        const code = JSON.parse(transactions.kdaLock.cmd).payload.exec.code;
        const plain = JSON.stringify(code);
        const tried = JSON.stringify(`(try "x" ${code})`);
        const cmd = transactions.kdaLock.cmd.replace(
          `"code":${plain}`,
          fields(plain, tried),
        );
        expect(cmd).not.toEqual(transactions.kdaLock.cmd);

        const result = extractor.extractData({
          ...transactions.kdaLock,
          cmd: cmd,
        });

        expect(result).toBeUndefined();
      },
    );

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when a field of the Rosen data is repeated
     * @dependencies
     * @scenario
     * - mock a valid lock transaction whose command has two `toAddress`
     *   fields in its Rosen data
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined, because the node and this reader
     *   would not agree on the address
     */
    it('should return undefined when a field of the Rosen data is repeated', () => {
      const cmd = transactions.kdaLock.cmd.replace(
        '"toAddress":',
        '"toAddress":"9hZxV3YNSfbCqS6GEses7DhAVSatvaoNtdsiNvkimPGG2c8fzkG","toAddress":',
      );
      expect(cmd).not.toEqual(transactions.kdaLock.cmd);

      const result = extractor.extractData({
        ...transactions.kdaLock,
        cmd: cmd,
      });

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when the code is not a single transfer matching the
     * transfer event
     * @dependencies
     * @scenario
     * - mock a valid lock transaction with changed code (the event is
     *   unchanged)
     * - run test for each code
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it.each([
      ['extra code after the transfer', (code: string) => `${code} (+ 1 2)`],
      ['another amount', (code: string) => code.replace('125.5', '125.6')],
      [
        'another sender',
        (code: string) =>
          code.replace(testData.senderAddress, `k:${'ab'.repeat(32)}`),
      ],
      [
        'another receiver',
        (code: string) =>
          code.replace(testData.lockAddress, `k:${'cd'.repeat(32)}`),
      ],
      [
        'another module',
        (code: string) => code.replace('coin.transfer', 'free.coin.transfer'),
      ],
      ['code which is not text', () => 5],
      ['no code', () => undefined],
    ])(
      'should return undefined when the code has %s',
      (_description, change) => {
        const result = extractor.extractData(
          withCode(transactions.kdaLock, change),
        );

        expect(result).toBeUndefined();
      },
    );

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should accept the
     * same amount written with trailing zeros in the code
     * @dependencies
     * @scenario
     * - mock a valid lock transaction whose code writes 125.5 as 125.500
     * - run test
     * - check returned value
     * @expected
     * - it should return the same data as for the original transaction
     */
    it('should accept the same amount written with trailing zeros in the code', () => {
      const result = extractor.extractData(
        withCode(transactions.kdaLock, (code) =>
          code.replace('125.5)', '125.500)'),
        ),
      );

      expect(result).toEqual(extractor.extractData(transactions.kdaLock));
      expect(result).toBeDefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should read a
     * token only when the token config pins the hash of the module that
     * emitted the transfer
     * @dependencies
     * @scenario
     * - mock extractors whose token config pins, for the Kadena token: the
     *   hash of the lock's event, another hash, an empty hash, a hash that
     *   is not text, and no hash at all
     * - run test on a token lock transaction with each
     * - check returned values
     * @expected
     * - the first should extract the data
     * - all others should return undefined: without the pinned version of
     *   its module a token is not read
     */
    it('should read a token only when the token config pins the hash of its module', async () => {
      const eventHash = transactions.tokenLock.events.find(
        (event) => event.params[1] === testData.lockAddress,
      )!.moduleHash;
      const pinned = async (extra: Record<string, unknown>) => {
        const map = new TokenMap();
        await map.updateConfigByJson(
          TestUtils.tokens.map((token) =>
            token.kadena?.tokenId ===
            'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC'
              ? { ...token, kadena: { ...token.kadena, extra: extra } }
              : token,
          ) as typeof TestUtils.tokens,
        );
        return new KadenaChainwebRosenExtractor(testData.lockAddress, map);
      };

      const matching = (await pinned({ moduleHash: eventHash })).extractData(
        transactions.tokenLock,
      );
      expect(matching).toEqual(extractor.extractData(transactions.tokenLock));
      expect(matching).toBeDefined();

      for (const extra of [
        { moduleHash: 'another-hash' },
        { moduleHash: '' },
        { moduleHash: 5 },
        {},
      ])
        expect(
          (await pinned(extra)).extractData(transactions.tokenLock),
        ).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should read KDA
     * without a pinned hash, and check the hash when one is pinned
     * @dependencies
     * @scenario
     * - mock extractors whose token config pins, for KDA: nothing, the
     *   hash of the lock's event, and another hash
     * - run test on a KDA lock transaction with each
     * - check returned values
     * @expected
     * - the first two should extract the data
     * - the third should return undefined
     */
    it('should read KDA without a pinned hash, and check the hash when one is pinned', async () => {
      const eventHash = transactions.kdaLock.events.find(
        (event) => event.params[1] === testData.lockAddress,
      )!.moduleHash;
      const pinned = async (extra: Record<string, unknown>) => {
        const map = new TokenMap();
        await map.updateConfigByJson(
          TestUtils.tokens.map((token) =>
            token.kadena?.tokenId === 'kda'
              ? { ...token, kadena: { ...token.kadena, extra: extra } }
              : token,
          ) as typeof TestUtils.tokens,
        );
        return new KadenaChainwebRosenExtractor(testData.lockAddress, map);
      };

      expect(
        (await pinned({})).extractData(transactions.kdaLock),
      ).toBeDefined();
      expect(
        (await pinned({ moduleHash: eventHash })).extractData(
          transactions.kdaLock,
        ),
      ).toBeDefined();
      expect(
        (await pinned({ moduleHash: 'another-hash' })).extractData(
          transactions.kdaLock,
        ),
      ).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when there are two transfers to the lock address
     * @dependencies
     * @scenario
     * - mock a transaction with two transfers to the lock address
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when there are two transfers to the lock address', () => {
      const result = extractor.extractData(transactions.twoTransfers);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when token is not supported on Kadena
     * @dependencies
     * @scenario
     * - mock a token lock transaction of an unknown module
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when token is not supported on Kadena', () => {
      const transaction = {
        ...transactions.tokenLock,
        events: transactions.tokenLock.events.map((event, index) =>
          index === 0
            ? { ...event, module: { namespace: 'free', name: 'unknown' } }
            : event,
        ),
      };

      const result = extractor.extractData(transaction);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when a module with the name of the native module is in
     * a namespace
     * @dependencies
     * @scenario
     * - mock a lock transaction whose transfer event is from `free.coin`
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when a module with the name of the native module is in a namespace', () => {
      const transaction = {
        ...transactions.kdaLock,
        events: transactions.kdaLock.events.map((event) => ({
          ...event,
          module: { namespace: 'free', name: 'coin' },
        })),
      };

      const result = extractor.extractData(transaction);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when token is not supported on the target chain
     * @dependencies
     * @scenario
     * - mock a lock transaction with a target chain that has no such token
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when token is not supported on the target chain', () => {
      const transaction = withRosenData(transactions.kdaLock, (rosen) => ({
        ...rosen,
        to: 'cardano',
      }));

      const result = extractor.extractData(transaction);

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when command is a continuation
     * @dependencies
     * @scenario
     * - mock a transaction with a continuation command and a transfer event
     *   to the lock address
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when command is a continuation', () => {
      const cmd = JSON.parse(transactions.kdaLock.cmd);
      cmd.payload = {
        cont: {
          pactId: 'id',
          step: 1,
          rollback: false,
          data: cmd.payload.exec.data,
          proof: null,
        },
      };

      const result = extractor.extractData({
        ...transactions.kdaLock,
        cmd: JSON.stringify(cmd),
      });

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when command is not valid JSON
     * @dependencies
     * @scenario
     * - mock a transaction with a broken command
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when command is not valid JSON', () => {
      const result = extractor.extractData({
        ...transactions.kdaLock,
        cmd: '{not-json',
      });

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should return
     * undefined when the transfer event is malformed
     * @dependencies
     * @scenario
     * - mock lock transactions with a malformed transfer event (amount as
     *   text, negative amount, more decimals than the token, zero amount,
     *   empty sender, extra parameter)
     * - run test for each
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it.each([
      ['amount as text', (p: Array<unknown>) => [p[0], p[1], '125.5']],
      [
        'negative amount',
        (p: Array<unknown>) => [p[0], p[1], { decimal: '-125.5' }],
      ],
      [
        'more decimals than the token',
        (p: Array<unknown>) => [p[0], p[1], { decimal: '0.0000000000001' }],
      ],
      ['zero amount', (p: Array<unknown>) => [p[0], p[1], { decimal: '0' }]],
      ['empty sender', (p: Array<unknown>) => ['', p[1], p[2]]],
      ['extra parameter', (p: Array<unknown>) => [...p, 'extra']],
    ])(
      'should return undefined when the transfer event is malformed (%s)',
      (_name, change) => {
        const transaction = {
          ...transactions.kdaLock,
          events: transactions.kdaLock.events.map((event, index) =>
            index === 0
              ? {
                  ...event,
                  params: change(event.params) as typeof event.params,
                }
              : event,
          ),
        };

        const result = extractor.extractData(transaction);

        expect(result).toBeUndefined();
      },
    );

    /**
     * @target `KadenaChainwebRosenExtractor.extractData` should ignore events
     * with other names to the lock address
     * @dependencies
     * @scenario
     * - mock a valid lock transaction with an additional non-transfer event
     *   that has the lock address as its second parameter
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be the same as the valid lock
     */
    it('should ignore events with other names to the lock address', () => {
      const lock = transactions.kdaLock;
      const transaction = {
        ...lock,
        events: [...lock.events, { ...lock.events[0], name: 'RECONCILE' }],
      };

      const expected = extractor.extractData(lock);
      expect(expected).toBeDefined();
      expect(extractor.extractData(transaction)).toStrictEqual(expected);
    });

    it('rejects a deposit when another transfer event is malformed', () => {
      const lock = transactions.kdaLock;
      const [sender, receiver] = lock.events[0].params;
      const transaction: KadenaChainwebTransaction = {
        ...lock,
        events: [
          ...lock.events,
          { ...lock.events[0], params: [sender, receiver, { int: '1.5' }] },
        ],
      };

      expect(extractor.get(transaction)).toBeUndefined();
    });
  });
});
