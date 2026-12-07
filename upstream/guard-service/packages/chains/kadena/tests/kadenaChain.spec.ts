import { vi } from 'vitest';

import { TokenMap } from '@rosen-bridge/tokens';
import {
  AssetNotSupportedError,
  ImpossibleBehavior,
  NotEnoughAssetsError,
  PaymentOrder,
  PaymentTransaction,
  SigningStatus,
  TransactionFormatError,
  TransactionType,
} from '@rosen-chains/abstract-chain';

import { KadenaChain, KadenaTxStatus, KadenaUtils, Serializer } from '../lib';
import TestKadenaNetwork from './network/testKadenaNetwork';
import * as testData from './testData';
import * as testUtils from './testUtils';

const getDecimals = (module: string) => (module === 'coin' ? 12 : 6);
const parse = (tx: PaymentTransaction) =>
  KadenaUtils.parsePaymentCommand(
    Serializer.deserialize(tx.txBytes).cmd,
    getDecimals,
  );

describe('KadenaChain', () => {
  beforeEach(() => {
    testUtils.mockedSignMediator.sign.mockReset();
    testUtils.mockedSignMediator.isInSign.mockReset();
  });

  describe('constructor', () => {
    /**
     * @target KadenaChain.constructor should initialize rosen-extractor
     * and supported tokens successfully
     * @dependencies
     * @scenario
     * - initialize KadenaChain
     * - check CHAIN variable in rosen-extractor and supported tokens
     * @expected
     * - CHAIN variable should be `kadena`
     * - supported tokens should be the tokens of the token map except KDA
     */
    it('should initialize rosen-extractor and supported tokens successfully', async () => {
      const { chain } = await testUtils.generateChain();

      expect(chain.extractor.chain).toEqual('kadena');
      expect(chain.supportedTokens).toEqual([testData.kbUsdc]);
    });

    /**
     * @target KadenaChain should update supported tokens on token map update
     * @dependencies
     * @scenario
     * - initialize KadenaChain with an empty token map
     * - check supported tokens
     * - update the token map
     * - check supported tokens
     * @expected
     * - before update, supported tokens should be empty
     * - after update, supported tokens should be updated
     */
    it('should update supported tokens on token map update', async () => {
      const tokenMap = new TokenMap();
      const chain = new KadenaChain(
        new TestKadenaNetwork(),
        testUtils.configs,
        tokenMap,
        testUtils.mockedSignMediator,
      );
      expect(chain.supportedTokens).toEqual([]);

      await tokenMap.updateConfigByJson(testData.tokens);

      expect(chain.supportedTokens).toEqual([testData.kbUsdc]);
    });

    /**
     * @target KadenaChain.constructor should throw error when lock address
     * is not a single-key account
     * @dependencies
     * @scenario
     * - initialize KadenaChain with an invalid lock address and expect
     *   exception thrown
     * @expected
     * - it should throw ImpossibleBehavior
     */
    it('should throw error when lock address is not a single-key account', async () => {
      const tokenMap = await testUtils.generateTokenMap();

      expect(
        () =>
          new KadenaChain(
            new TestKadenaNetwork(),
            {
              ...testUtils.configs,
              addresses: { ...testUtils.configs.addresses, lock: 'bridge' },
            },
            tokenMap,
            testUtils.mockedSignMediator,
          ),
      ).toThrow(ImpossibleBehavior);
    });
  });

  describe('generateMultipleTransactions', () => {
    /**
     * @target KadenaChain.generateMultipleTransactions should generate
     * payment transaction successfully for KDA payment
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and chain time
     * - run test for an order with 1.5 KDA (wrapped value)
     * - check returned value
     * @expected
     * - one PaymentTransaction should be returned with the given eventId
     *   and type, and the hash of its command as txId
     * - the command should transfer the unwrapped amount to the receiver
     *   with the configured gas and time to live, the time of the latest
     *   block as creation time and the event id in its nonce
     * - the transaction should not have any signature
     */
    it('should generate payment transaction successfully for KDA payment', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const order: PaymentOrder = [
        {
          address: testUtils.receiverAddress,
          assets: { nativeToken: 1500000000n, tokens: [] },
        },
      ];

      const result = await chain.generateMultipleTransactions(
        testData.eventId,
        TransactionType.payment,
        order,
        [],
        [],
      );

      expect(result.length).toEqual(1);
      const command = Serializer.deserialize(result[0].txBytes);
      expect(result[0].txId).toEqual(KadenaUtils.hashCommand(command.cmd));
      expect(command.hash).toEqual(result[0].txId);
      expect(command.sigs).toEqual([]);
      expect(result[0].eventId).toEqual(testData.eventId);
      expect(result[0].txType).toEqual(TransactionType.payment);
      expect(result[0].network).toEqual('kadena');
      expect(parse(result[0])).toEqual(testUtils.paymentParams());
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should generate
     * a single transaction for a payment with KDA and a token
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and chain time
     * - run test for an order with KDA and kb-USDC to one address
     * - check returned value
     * @expected
     * - one PaymentTransaction should be returned with two transfers
     */
    it('should generate a single transaction for a payment with KDA and a token', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const order: PaymentOrder = [
        {
          address: testUtils.receiverAddress,
          assets: {
            nativeToken: 1000000000n,
            tokens: [{ id: testData.kbUsdc, value: 2000001n }],
          },
        },
      ];

      const result = await chain.generateMultipleTransactions(
        testData.eventId,
        TransactionType.payment,
        order,
        [],
        [],
      );

      expect(result.length).toEqual(1);
      expect(parse(result[0]).transfers).toEqual([
        { module: 'coin', amount: 1000000000000n, decimals: 12 },
        { module: testData.kbUsdc, amount: 2000001n, decimals: 6 },
      ]);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should generate one
     * transaction per payment with different nonces
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and chain time
     * - run test for an order with two identical payments
     * - check returned value
     * @expected
     * - two PaymentTransactions should be returned
     * - nonces should end with index 0 and 1, so transaction ids differ
     */
    it('should generate one transaction per payment with different nonces', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const payment = {
        address: testUtils.receiverAddress,
        assets: { nativeToken: 1500000000n, tokens: [] },
      };

      const result = await chain.generateMultipleTransactions(
        testData.eventId,
        TransactionType.payment,
        [payment, structuredClone(payment)],
        [],
        [],
      );

      expect(result.length).toEqual(2);
      expect(parse(result[0]).nonce).toEqual(`rosen:${testData.eventId}:0`);
      expect(parse(result[1]).nonce).toEqual(`rosen:${testData.eventId}:1`);
      expect(result[0].txId).not.toEqual(result[1].txId);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should check the
     * balance for the order, the fees and the ongoing transactions
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and chain time
     * - run test for an order with 1.5 KDA, with one unsigned and one
     *   signed ongoing transaction (1.5 KDA and 2 kb-USDC + 1 KDA)
     * - check if function got called
     * @expected
     * - hasLockAddressEnoughAssets should got called with the sum of the
     *   three transfers and three command fees (wrapped values)
     */
    it('should check the balance for the order, the fees and the ongoing transactions', async () => {
      const { chain, network } = await testUtils.generateChain();
      const spy = testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const unsigned = testUtils.generatePaymentTransaction();
      const signed = testUtils.generatePaymentTransaction({
        transfers: [
          { module: 'coin', amount: 1000000000000n, decimals: 12 },
          { module: testData.kbUsdc, amount: 2000000n, decimals: 6 },
        ],
        nonce: `rosen:${'a'.repeat(64)}:0`,
      });

      await chain.generateMultipleTransactions(
        testData.eventId,
        TransactionType.payment,
        [
          {
            address: testUtils.receiverAddress,
            assets: { nativeToken: 1500000000n, tokens: [] },
          },
        ],
        [unsigned],
        [Buffer.from(signed.txBytes).toString('hex')],
      );

      expect(spy).toHaveBeenCalledWith({
        nativeToken:
          1500000000n +
          1500000000n +
          1000000000n +
          3n * testUtils.wrappedCommandFee,
        tokens: [{ id: testData.kbUsdc, value: 2000000n }],
      });
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should throw error
     * when lock address does not have enough assets
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets to return false
     * - run test and expect exception thrown
     * @expected
     * - it should throw NotEnoughAssetsError
     */
    it('should throw error when lock address does not have enough assets', async () => {
      const { chain } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, false);

      await expect(async () => {
        await chain.generateMultipleTransactions(
          testData.eventId,
          TransactionType.payment,
          [
            {
              address: testUtils.receiverAddress,
              assets: { nativeToken: 1500000000n, tokens: [] },
            },
          ],
          [],
          [],
        );
      }).rejects.toThrow(NotEnoughAssetsError);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should throw error
     * when token is not supported
     * @dependencies
     * @scenario
     * - run test for an order with an unknown token and expect exception
     *   thrown
     * @expected
     * - it should throw AssetNotSupportedError
     */
    it('should throw error when token is not supported', async () => {
      const { chain } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);

      await expect(async () => {
        await chain.generateMultipleTransactions(
          testData.eventId,
          TransactionType.payment,
          [
            {
              address: testUtils.receiverAddress,
              assets: {
                nativeToken: 0n,
                tokens: [{ id: 'free.unknown-token', value: 1n }],
              },
            },
          ],
          [],
          [],
        );
      }).rejects.toThrow(AssetNotSupportedError);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should throw error
     * when the address is not a single-key account, is the lock address,
     * or nothing is paid
     * @dependencies
     * @scenario
     * - run test for an order to a named account, for an order to the lock
     *   address itself (such a transfer always fails on chain) and for an
     *   order with no asset, and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it('should throw error when the address is not a single-key account or nothing is paid', async () => {
      const { chain } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);

      for (const payment of [
        { address: 'alice', assets: { nativeToken: 1n, tokens: [] } },
        {
          address: testUtils.lockAddress,
          assets: { nativeToken: 1n, tokens: [] },
        },
        {
          address: testUtils.receiverAddress,
          assets: { nativeToken: 0n, tokens: [] },
        },
      ])
        await expect(async () => {
          await chain.generateMultipleTransactions(
            testData.eventId,
            TransactionType.payment,
            [payment],
            [],
            [],
          );
        }).rejects.toThrow(TransactionFormatError);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should return empty
     * list for an empty order
     * @dependencies
     * @scenario
     * - run test for an empty order
     * - check returned value
     * @expected
     * - it should be an empty list
     */
    it('should return empty list for an empty order', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.generateMultipleTransactions(
        testData.eventId,
        TransactionType.payment,
        [],
        [],
        [],
      );

      expect(result).toEqual([]);
    });
  });

  describe('verifyTokenDecimals', () => {
    const order: PaymentOrder = [
      {
        address: testUtils.receiverAddress,
        assets: { nativeToken: 1500000000n, tokens: [] },
      },
    ];
    const mockPrecision = (network: TestKadenaNetwork, precision: number) =>
      vi
        .spyOn(network, 'getTokenDetail')
        .mockImplementation(async (tokenId) => ({
          tokenId: tokenId,
          name: tokenId,
          decimals: precision,
        }));

    /**
     * @target KadenaChain.verifyTokenDecimals should pass when the token
     * map and the chain agree
     * @dependencies
     * @scenario
     * - mock the network to report the precision of the token map
     * - run test
     * - check if function got called
     * @expected
     * - it should not throw
     * - the precision should be read for the token and not for KDA
     */
    it('should pass when the token map and the chain agree', async () => {
      const { chain, network } = await testUtils.generateChain();
      const getTokenDetail = mockPrecision(network, 6);

      await chain.verifyTokenDecimals();

      expect(getTokenDetail).toHaveBeenCalledTimes(1);
      expect(getTokenDetail).toHaveBeenCalledWith(testData.kbUsdc);
    });

    /**
     * @target KadenaChain.verifyTokenDecimals should throw error when a
     * token has another precision on chain
     * @dependencies
     * @scenario
     * - mock the network to report precision 12 for the token with 6
     *   decimals in the token map
     * - run test and expect exception thrown
     * @expected
     * - it should throw ImpossibleBehavior
     */
    it('should throw error when a token has another precision on chain', async () => {
      const { chain, network } = await testUtils.generateChain();
      mockPrecision(network, 12);

      await expect(async () => {
        await chain.verifyTokenDecimals();
      }).rejects.toThrow(ImpossibleBehavior);
    });

    /**
     * @target KadenaChain.verifyTokenDecimals should throw error when the
     * token map gives KDA other decimals than 12
     * @dependencies
     * @scenario
     * - update the token map with 8 decimals for KDA
     * - run test and expect exception thrown
     * @expected
     * - it should throw ImpossibleBehavior
     */
    it('should throw error when the token map gives KDA other decimals than 12', async () => {
      const { chain } = await testUtils.generateChain();
      const tokens = structuredClone(testData.tokens);
      tokens[0].kadena.decimals = 8;
      await chain['tokenMap'].updateConfigByJson(tokens);

      await expect(async () => {
        await chain.verifyTokenDecimals();
      }).rejects.toThrow(ImpossibleBehavior);
    });

    /**
     * @target KadenaChain.generateMultipleTransactions should not build a
     * payment while the decimals of the token map differ from the chain
     * @dependencies
     * @scenario
     * - mock the network to report another precision
     * - run test and expect exception thrown
     * - mock the network to report the right precision
     * - run test again
     * @expected
     * - the first run should throw ImpossibleBehavior
     * - the second run should return one transaction, so a failed check
     *   is run again
     */
    it('should not build a payment while the decimals of the token map differ from the chain', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const generate = () =>
        chain.generateMultipleTransactions(
          testData.eventId,
          TransactionType.payment,
          order,
          [],
          [],
        );
      mockPrecision(network, 12);

      await expect(generate).rejects.toThrow(ImpossibleBehavior);

      mockPrecision(network, 6);
      const result = await generate();
      expect(result.length).toEqual(1);
    });

    /**
     * @target KadenaChain.signTransaction should not sign while the
     * decimals of the token map differ from the chain
     * @dependencies
     * @scenario
     * - mock the network to report another precision
     * - run test and expect exception thrown
     * - check if function got called
     * @expected
     * - it should throw ImpossibleBehavior
     * - sign mediator should not got called
     */
    it('should not sign while the decimals of the token map differ from the chain', async () => {
      const { chain, network } = await testUtils.generateChain();
      mockPrecision(network, 12);

      await expect(async () => {
        await chain.signTransaction(testUtils.generatePaymentTransaction(), 0);
      }).rejects.toThrow(ImpossibleBehavior);
      expect(testUtils.mockedSignMediator.sign).not.toHaveBeenCalled();
    });

    /**
     * @target KadenaChain should check the decimals once per token map
     * @dependencies
     * @scenario
     * - generate two transactions
     * - check if function got called
     * - update the token map
     * - generate another transaction
     * - check if function got called
     * @expected
     * - the precision should be read once for the two transactions
     * - it should be read again after the token map update
     */
    it('should check the decimals once per token map', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const getTokenDetail = mockPrecision(network, 6);
      const generate = () =>
        chain.generateMultipleTransactions(
          testData.eventId,
          TransactionType.payment,
          order,
          [],
          [],
        );

      await generate();
      await generate();
      expect(getTokenDetail).toHaveBeenCalledTimes(1);

      await chain['tokenMap'].updateConfigByJson(testData.tokens);
      await generate();
      expect(getTokenDetail).toHaveBeenCalledTimes(2);
    });
  });

  describe('getTransactionAssets', () => {
    /**
     * @target KadenaChain.getTransactionAssets should return the transfers
     * and the maximum fee as wrapped values
     * @dependencies
     * @scenario
     * - mock a PaymentTransaction with 1 KDA and 2.000001 kb-USDC
     * - run test
     * - check returned value
     * @expected
     * - input and output assets should be equal
     * - native token should be the transfer plus gas limit times gas price
     */
    it('should return the transfers and the maximum fee as wrapped values', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.generatePaymentTransaction({
        transfers: [
          { module: 'coin', amount: 1000000000000n, decimals: 12 },
          { module: testData.kbUsdc, amount: 2000001n, decimals: 6 },
        ],
      });

      const result = await chain.getTransactionAssets(tx);

      const expected = {
        nativeToken: 1000000000n + testUtils.wrappedCommandFee,
        tokens: [{ id: testData.kbUsdc, value: 2000001n }],
      };
      expect(result.inputAssets).toEqual(expected);
      expect(result.outputAssets).toEqual(expected);
    });
  });

  describe('extractTransactionOrder', () => {
    /**
     * @target KadenaChain.extractTransactionOrder should return the order
     * a transaction was generated for
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and chain time
     * - generate a transaction for an order with KDA and a token
     * - run test
     * - check returned value
     * @expected
     * - it should be the original order
     */
    it('should return the order a transaction was generated for', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'getChainTime').mockResolvedValue(testUtils.chainTime);
      const order: PaymentOrder = [
        {
          address: testUtils.receiverAddress,
          assets: {
            nativeToken: 1500000000n,
            tokens: [{ id: testData.kbUsdc, value: 2000001n }],
          },
        },
      ];
      const tx = await chain.generateTransaction(
        testData.eventId,
        TransactionType.payment,
        order,
        [],
        [],
      );

      const result = chain.extractTransactionOrder(tx);

      expect(result).toEqual(order);
    });

    /**
     * @target KadenaChain.extractTransactionOrder should throw error when
     * the command is not a bridge payment command
     * @dependencies
     * @scenario
     * - mock a PaymentTransaction with a mainnet transfer command
     * - run test and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it('should throw error when the command is not a bridge payment command', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.toPaymentTransaction(testData.mainnetCommand.cmd);

      expect(() => chain.extractTransactionOrder(tx)).toThrow(
        TransactionFormatError,
      );
    });
  });

  describe('verifyTransactionFee', () => {
    /**
     * @target KadenaChain.verifyTransactionFee should return true when gas
     * limit, gas price and creation time are set properly
     * @dependencies
     * @scenario
     * - mock chain time (within tolerance, before and after creation time)
     * - run test
     * - check returned value
     * @expected
     * - it should return true
     */
    it.each([0, 600, -600])(
      'should return true when gas limit, gas price and creation time are set properly (time difference %s)',
      async (difference) => {
        const { chain, network } = await testUtils.generateChain();
        vi.spyOn(network, 'getChainTime').mockResolvedValue(
          testUtils.chainTime + difference,
        );

        const result = await chain.verifyTransactionFee(
          testUtils.generatePaymentTransaction(),
        );

        expect(result).toEqual(true);
      },
    );

    /**
     * @target KadenaChain.verifyTransactionFee should return false when
     * gas limit, gas price or creation time is wrong
     * @dependencies
     * @scenario
     * - mock chain time
     * - run test for each wrong parameter (higher and lower gas limit and
     *   price, creation time too old and too far in the future)
     * - check returned value
     * @expected
     * - it should return false
     */
    it.each([
      ['higher gas limit', { gasLimit: 2501n }],
      ['lower gas limit', { gasLimit: 2499n }],
      ['higher gas price', { gasPrice: 100001n }],
      ['lower gas price', { gasPrice: 99999n }],
      ['old creation time', { creationTime: testUtils.chainTime - 601 }],
      ['future creation time', { creationTime: testUtils.chainTime + 601 }],
    ])(
      'should return false when gas limit, gas price or creation time is wrong (%s)',
      async (_name, override) => {
        const { chain, network } = await testUtils.generateChain();
        vi.spyOn(network, 'getChainTime').mockResolvedValue(
          testUtils.chainTime,
        );

        const result = await chain.verifyTransactionFee(
          testUtils.generatePaymentTransaction(override),
        );

        expect(result).toEqual(false);
      },
    );

    /**
     * @target KadenaChain.verifyTransactionFee should return false when
     * the command is not a bridge payment command
     * @dependencies
     * @scenario
     * - run test with a mainnet transfer command
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when the command is not a bridge payment command', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.verifyTransactionFee(
        testUtils.toPaymentTransaction(testData.mainnetCommand.cmd),
      );

      expect(result).toEqual(false);
    });
  });

  describe('verifyTransactionExtraConditions', () => {
    /**
     * @target KadenaChain.verifyTransactionExtraConditions should return
     * true when all conditions are met
     * @dependencies
     * @scenario
     * - run test for a payment with KDA and a token, and for a transaction
     *   with empty eventId
     * - check returned value
     * @expected
     * - it should return true
     */
    it('should return true when all conditions are met', async () => {
      const { chain } = await testUtils.generateChain();
      const paymentTx = testUtils.generatePaymentTransaction({
        transfers: [
          { module: 'coin', amount: 1000000000000n, decimals: 12 },
          { module: testData.kbUsdc, amount: 2000001n, decimals: 6 },
        ],
      });
      const coldTx = testUtils.generatePaymentTransaction(
        { nonce: 'rosen::0', receiver: testUtils.coldAddress },
        { eventId: '', txType: TransactionType.coldStorage },
      );

      expect(
        chain.verifyTransactionExtraConditions(
          paymentTx,
          SigningStatus.UnSigned,
        ),
      ).toEqual(true);
      expect(
        chain.verifyTransactionExtraConditions(coldTx, SigningStatus.UnSigned),
      ).toEqual(true);
    });

    /**
     * @target KadenaChain.verifyTransactionExtraConditions should return
     * false when a parameter of the command is unexpected
     * @dependencies
     * @scenario
     * - run test for each unexpected parameter (network, chain, sender,
     *   time to live, nonce of another event, nonce without index, nonce
     *   with extra text, unsupported token)
     * - check returned value
     * @expected
     * - it should return false
     */
    it.each([
      ['other network', { networkId: 'testnet04' }],
      ['other chain', { chainId: '0' }],
      ['other sender', { sender: `k:${'ee'.repeat(32)}` }],
      ['other time to live', { ttl: 172800 }],
      ['nonce of another event', { nonce: `rosen:${'a'.repeat(64)}:0` }],
      ['nonce without index', { nonce: `rosen:${testData.eventId}:` }],
      ['nonce without prefix', { nonce: testData.eventId }],
      ['nonce with extra text', { nonce: `rosen:${testData.eventId}:0:x` }],
      ['nonce with padded index', { nonce: `rosen:${testData.eventId}:01` }],
    ])(
      'should return false when a parameter of the command is unexpected (%s)',
      async (_name, override) => {
        const { chain } = await testUtils.generateChain();

        const result = chain.verifyTransactionExtraConditions(
          testUtils.generatePaymentTransaction(override),
          SigningStatus.UnSigned,
        );

        expect(result).toEqual(false);
      },
    );

    /**
     * @target KadenaChain.verifyTransactionExtraConditions should return
     * false when a transferred token is not supported
     * @dependencies
     * @scenario
     * - build a command which transfers a token outside the token map
     * - run test
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when a transferred token is not supported', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.generatePaymentTransaction({
        transfers: [{ module: 'free.unknown-token', amount: 1n, decimals: 6 }],
      });

      const result = chain.verifyTransactionExtraConditions(
        tx,
        SigningStatus.UnSigned,
      );

      expect(result).toEqual(false);
    });

    /**
     * @target KadenaChain.verifyTransactionExtraConditions should return
     * false when the command has extra code
     * @dependencies
     * @scenario
     * - add a second transfer to the code of a valid command
     * - run test
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when the command has extra code', async () => {
      const { chain } = await testUtils.generateChain();
      const command = JSON.parse(
        KadenaUtils.buildPaymentCommand(testUtils.paymentParams()),
      );
      command.payload.exec.code += `\n(coin.transfer "${testUtils.lockAddress}" "k:${'ee'.repeat(32)}" 5.0)`;

      const result = chain.verifyTransactionExtraConditions(
        testUtils.toPaymentTransaction(JSON.stringify(command)),
        SigningStatus.UnSigned,
      );

      expect(result).toEqual(false);
    });

    /**
     * @target KadenaChain.verifyTransactionExtraConditions should return
     * false when transaction id is not the hash of the command
     * @dependencies
     * @scenario
     * - run test with a wrong txId and with a wrong hash in the bytes
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when transaction id is not the hash of the command', async () => {
      const { chain } = await testUtils.generateChain();
      const cmd = KadenaUtils.buildPaymentCommand(testUtils.paymentParams());
      const otherHash = testData.mainnetCommand.hash;

      expect(
        chain.verifyTransactionExtraConditions(
          testUtils.toPaymentTransaction(cmd, { txId: otherHash }),
          SigningStatus.UnSigned,
        ),
      ).toEqual(false);
      expect(
        chain.verifyTransactionExtraConditions(
          testUtils.toPaymentTransaction(cmd, { hash: otherHash }),
          SigningStatus.UnSigned,
        ),
      ).toEqual(false);
    });

    /**
     * @target KadenaChain.verifyTransactionExtraConditions should verify
     * the signature according to the signing status
     * @dependencies
     * @scenario
     * - sign a valid command with the key of the lock address
     * - run test for signed and unsigned transactions in both statuses,
     *   and for a transaction with a changed signature
     * - check returned value
     * @expected
     * - signed transaction should be verified only as Signed
     * - unsigned transaction should be verified only as UnSigned
     * - a changed signature should not be verified
     */
    it('should verify the signature according to the signing status', async () => {
      const { chain } = await testUtils.generateChain();
      const cmd = KadenaUtils.buildPaymentCommand(testUtils.paymentParams());
      const signature = testUtils.signWithLockKey(
        KadenaUtils.hashCommandBytes(cmd),
      );
      const changed = (signature[0] === 'a' ? 'b' : 'a') + signature.slice(1);
      const unsignedTx = testUtils.toPaymentTransaction(cmd);
      const signedTx = testUtils.toPaymentTransaction(cmd, {
        sigs: [{ sig: signature }],
      });
      const badTx = testUtils.toPaymentTransaction(cmd, {
        sigs: [{ sig: changed }],
      });
      const twoSigsTx = testUtils.toPaymentTransaction(cmd, {
        sigs: [{ sig: signature }, { sig: signature }],
      });

      expect(
        chain.verifyTransactionExtraConditions(signedTx, SigningStatus.Signed),
      ).toEqual(true);
      expect(
        chain.verifyTransactionExtraConditions(
          signedTx,
          SigningStatus.UnSigned,
        ),
      ).toEqual(false);
      expect(
        chain.verifyTransactionExtraConditions(
          unsignedTx,
          SigningStatus.UnSigned,
        ),
      ).toEqual(true);
      expect(
        chain.verifyTransactionExtraConditions(
          unsignedTx,
          SigningStatus.Signed,
        ),
      ).toEqual(false);
      expect(
        chain.verifyTransactionExtraConditions(badTx, SigningStatus.Signed),
      ).toEqual(false);
      expect(
        chain.verifyTransactionExtraConditions(twoSigsTx, SigningStatus.Signed),
      ).toEqual(false);
    });
  });

  describe('isTxValid', () => {
    /**
     * @target KadenaChain.isTxValid should return true when transaction is
     * successful in blockchain
     * @dependencies
     * @scenario
     * - mock network to return succeed status
     * - run test
     * - check returned value
     * @expected
     * - it should be valid
     */
    it('should return true when transaction is successful in blockchain', async () => {
      const { chain, network } = await testUtils.generateChain();
      vi.spyOn(network, 'getTransactionStatus').mockResolvedValue(
        KadenaTxStatus.succeed,
      );

      const result = await chain.isTxValid(
        testUtils.generatePaymentTransaction(),
        SigningStatus.Signed,
      );

      expect(result).toEqual({ isValid: true, details: undefined });
    });

    /**
     * @target KadenaChain.isTxValid should return false when transaction
     * is failed in blockchain
     * @dependencies
     * @scenario
     * - mock network to return failed status
     * - run test
     * - check returned value
     * @expected
     * - it should be invalid and unexpected
     */
    it('should return false when transaction is failed in blockchain', async () => {
      const { chain, network } = await testUtils.generateChain();
      vi.spyOn(network, 'getTransactionStatus').mockResolvedValue(
        KadenaTxStatus.failed,
      );

      const result = await chain.isTxValid(
        testUtils.generatePaymentTransaction(),
        SigningStatus.Signed,
      );

      expect(result).toEqual({
        isValid: false,
        details: { reason: expect.any(String), unexpected: true },
      });
    });

    /**
     * @target KadenaChain.isTxValid should return true when transaction is
     * not found and its time to live (plus margin) has not ended
     * @dependencies
     * @scenario
     * - mock network to return not-found status
     * - mock chain time (same as creation time, and exactly at the end of
     *   time to live plus margin)
     * - run test
     * - check returned value
     * @expected
     * - it should be valid
     */
    it.each([0, 28800, 28800 + 300])(
      'should return true when transaction is not found and its time to live (plus margin) has not ended (%s seconds)',
      async (passed) => {
        const { chain, network } = await testUtils.generateChain();
        vi.spyOn(network, 'getTransactionStatus').mockResolvedValue(
          KadenaTxStatus.notFound,
        );
        vi.spyOn(network, 'getChainTime').mockResolvedValue(
          testUtils.chainTime + passed,
        );

        const result = await chain.isTxValid(
          testUtils.generatePaymentTransaction(),
          SigningStatus.UnSigned,
        );

        expect(result).toEqual({ isValid: true, details: undefined });
      },
    );

    /**
     * @target KadenaChain.isTxValid should return false when transaction
     * is not found and its time to live (plus margin) has ended
     * @dependencies
     * @scenario
     * - mock network to return not-found status
     * - mock chain time one second after the end of time to live plus margin
     * - run test
     * - check returned value
     * @expected
     * - it should be invalid and expected
     */
    it('should return false when transaction is not found and its time to live (plus margin) has ended', async () => {
      const { chain, network } = await testUtils.generateChain();
      vi.spyOn(network, 'getTransactionStatus').mockResolvedValue(
        KadenaTxStatus.notFound,
      );
      vi.spyOn(network, 'getChainTime').mockResolvedValue(
        testUtils.chainTime + 28800 + 300 + 1,
      );

      const result = await chain.isTxValid(
        testUtils.generatePaymentTransaction(),
        SigningStatus.Signed,
      );

      expect(result).toEqual({
        isValid: false,
        details: { reason: expect.any(String), unexpected: false },
      });
    });

    /**
     * @target KadenaChain.isTxValid should return false when the command
     * cannot be parsed
     * @dependencies
     * @scenario
     * - run test with a mainnet transfer command
     * - check returned value
     * @expected
     * - it should be invalid and expected
     */
    it('should return false when the command cannot be parsed', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.isTxValid(
        testUtils.toPaymentTransaction(testData.mainnetCommand.cmd),
        SigningStatus.UnSigned,
      );

      expect(result).toEqual({
        isValid: false,
        details: { reason: expect.any(String), unexpected: false },
      });
    });
  });

  describe('signTransaction', () => {
    /**
     * @target KadenaChain.signTransaction should return the transaction
     * with the signature of the lock address
     * @dependencies
     * @scenario
     * - mock sign mediator to sign with the key of the lock address
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - the signed transaction should have the same id, event and type
     * - it should have exactly one signature which is verified
     * - sign mediator should got called with the hash of the command
     */
    it('should return the transaction with the signature of the lock address', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.generatePaymentTransaction();
      const cmd = Serializer.deserialize(tx.txBytes).cmd;
      testUtils.mockedSignMediator.sign.mockImplementation(
        async (hash: Uint8Array) => testUtils.signWithLockKey(hash),
      );

      const result = await chain.signTransaction(tx, 0);

      expect(result.txId).toEqual(tx.txId);
      expect(result.eventId).toEqual(tx.eventId);
      expect(result.txType).toEqual(tx.txType);
      const signed = Serializer.deserialize(result.txBytes);
      expect(signed.cmd).toEqual(cmd);
      expect(signed.sigs.length).toEqual(1);
      expect(
        chain.verifyTransactionExtraConditions(result, SigningStatus.Signed),
      ).toEqual(true);
      expect(testUtils.mockedSignMediator.sign).toHaveBeenCalledWith(
        KadenaUtils.hashCommandBytes(cmd),
      );
    });

    /**
     * @target KadenaChain.signTransaction should throw error when the
     * signature is not valid for the lock address
     * @dependencies
     * @scenario
     * - mock sign mediator to return a signature of another message
     * - run test and expect exception thrown
     * @expected
     * - it should throw ImpossibleBehavior
     */
    it('should throw error when the signature is not valid for the lock address', async () => {
      const { chain } = await testUtils.generateChain();
      testUtils.mockedSignMediator.sign.mockResolvedValue(
        testUtils.signWithLockKey(Uint8Array.from([1, 2, 3])),
      );

      await expect(async () => {
        await chain.signTransaction(testUtils.generatePaymentTransaction(), 0);
      }).rejects.toThrow(ImpossibleBehavior);
    });
  });

  describe('isTransactionInSign', () => {
    /**
     * @target KadenaChain.isTransactionInSign should return the status of
     * the sign mediator for the hash of the command
     * @dependencies
     * @scenario
     * - mock sign mediator
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the value returned by the sign mediator
     * - sign mediator should got called with the hash of the command
     */
    it('should return the status of the sign mediator for the hash of the command', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.generatePaymentTransaction();
      testUtils.mockedSignMediator.isInSign.mockResolvedValue(true);

      const result = await chain.isTransactionInSign(tx);

      expect(result).toEqual(true);
      expect(testUtils.mockedSignMediator.isInSign).toHaveBeenCalledWith(
        KadenaUtils.hashCommandBytes(Serializer.deserialize(tx.txBytes).cmd),
      );
    });
  });

  describe('submitTransaction', () => {
    const signedTransaction = () => {
      const cmd = KadenaUtils.buildPaymentCommand(testUtils.paymentParams());
      return testUtils.toPaymentTransaction(cmd, {
        sigs: [
          { sig: testUtils.signWithLockKey(KadenaUtils.hashCommandBytes(cmd)) },
        ],
      });
    };

    /**
     * @target KadenaChain.submitTransaction should submit the transaction
     * when it is signed and lock address has enough assets
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and network submitTransaction
     * - run test
     * - check if function got called
     * @expected
     * - network submitTransaction should got called with the signed command
     */
    it('should submit the transaction when it is signed and lock address has enough assets', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      const submitSpy = vi
        .spyOn(network, 'submitTransaction')
        .mockResolvedValue();
      const tx = signedTransaction();

      await chain.submitTransaction(tx);

      expect(submitSpy).toHaveBeenCalledWith(
        Serializer.deserialize(tx.txBytes),
      );
    });

    /**
     * @target KadenaChain.submitTransaction should not submit the
     * transaction when it is not signed
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets and network submitTransaction
     * - run test with an unsigned transaction
     * - check if function got called
     * @expected
     * - network submitTransaction should not got called
     */
    it('should not submit the transaction when it is not signed', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      const submitSpy = vi
        .spyOn(network, 'submitTransaction')
        .mockResolvedValue();

      await chain.submitTransaction(testUtils.generatePaymentTransaction());

      expect(submitSpy).not.toHaveBeenCalled();
    });

    /**
     * @target KadenaChain.submitTransaction should not submit the
     * transaction when lock address does not have enough assets
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets to return false
     * - run test
     * - check if function got called
     * @expected
     * - network submitTransaction should not got called
     */
    it('should not submit the transaction when lock address does not have enough assets', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, false);
      const submitSpy = vi
        .spyOn(network, 'submitTransaction')
        .mockResolvedValue();

      await chain.submitTransaction(signedTransaction());

      expect(submitSpy).not.toHaveBeenCalled();
    });

    /**
     * @target KadenaChain.submitTransaction should not throw when the
     * network fails
     * @dependencies
     * @scenario
     * - mock hasLockAddressEnoughAssets
     * - mock network submitTransaction to throw
     * - run test
     * @expected
     * - it should not throw any error
     */
    it('should not throw when the network fails', async () => {
      const { chain, network } = await testUtils.generateChain();
      testUtils.mockHasLockAddressEnoughAssets(chain, true);
      vi.spyOn(network, 'submitTransaction').mockRejectedValue(
        new Error('node is down'),
      );

      await expect(
        chain.submitTransaction(signedTransaction()),
      ).resolves.toBeUndefined();
    });
  });

  describe('verifyPaymentTransaction', () => {
    /**
     * @target KadenaChain.verifyPaymentTransaction should return true when
     * transaction id is the hash of the command
     * @dependencies
     * @scenario
     * - run test
     * - check returned value
     * @expected
     * - it should return true
     */
    it('should return true when transaction id is the hash of the command', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.verifyPaymentTransaction(
        testUtils.generatePaymentTransaction(),
      );

      expect(result).toEqual(true);
    });

    /**
     * @target KadenaChain.verifyPaymentTransaction should return false
     * when transaction id is inconsistent
     * @dependencies
     * @scenario
     * - run test with a wrong txId
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when transaction id is inconsistent', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.verifyPaymentTransaction(
        testUtils.generatePaymentTransaction(
          {},
          { txId: testData.mainnetCommand.hash },
        ),
      );

      expect(result).toEqual(false);
    });
  });

  describe('rawTxToPaymentTransaction', () => {
    /**
     * @target KadenaChain.rawTxToPaymentTransaction should construct
     * transaction successfully
     * @dependencies
     * @scenario
     * - run test with a command and with an object which has the command
     * - check returned value
     * @expected
     * - it should be a manual transaction with empty eventId, the hash of
     *   the command as txId and no signature
     */
    it('should construct transaction successfully', async () => {
      const { chain } = await testUtils.generateChain();
      const cmd = KadenaUtils.buildPaymentCommand(
        testUtils.paymentParams({ nonce: 'rosen::0' }),
      );
      const expected = testUtils.toPaymentTransaction(cmd, {
        eventId: '',
        txType: TransactionType.manual,
      });

      const fromCommand = await chain.rawTxToPaymentTransaction(cmd);
      const fromObject = await chain.rawTxToPaymentTransaction(
        JSON.stringify({ cmd: cmd }),
      );

      expect(fromCommand.toJson()).toEqual(expected.toJson());
      expect(fromObject.toJson()).toEqual(expected.toJson());
    });

    /**
     * @target KadenaChain.rawTxToPaymentTransaction should throw error
     * when the command is not a bridge payment command
     * @dependencies
     * @scenario
     * - run test with a mainnet transfer command and with broken JSON, and
     *   expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it('should throw error when the command is not a bridge payment command', async () => {
      const { chain } = await testUtils.generateChain();

      for (const raw of [testData.mainnetCommand.cmd, '{not-json'])
        await expect(async () => {
          await chain.rawTxToPaymentTransaction(raw);
        }).rejects.toThrow(TransactionFormatError);
    });
  });

  describe('PaymentTransactionFromJson', () => {
    /**
     * @target KadenaChain.PaymentTransactionFromJson should construct
     * transaction from its json successfully
     * @dependencies
     * @scenario
     * - run test with the json of a transaction
     * - check returned value
     * @expected
     * - it should be the original transaction
     */
    it('should construct transaction from its json successfully', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = testUtils.generatePaymentTransaction();

      const result = chain.PaymentTransactionFromJson(tx.toJson());

      expect(result.toJson()).toEqual(tx.toJson());
    });
  });

  describe('getAddressAssets', () => {
    /**
     * @target KadenaChain.getAddressAssets should return wrapped balances
     * of KDA and supported tokens
     * @dependencies
     * @scenario
     * - mock network balances
     * - run test
     * - check returned value
     * @expected
     * - KDA should be wrapped to 9 decimals (rounded up)
     * - token balance should be returned as is
     */
    it('should return wrapped balances of KDA and supported tokens', async () => {
      const { chain, network } = await testUtils.generateChain();
      vi.spyOn(network, 'getAddressBalanceForNativeToken').mockResolvedValue(
        6462447541162371n,
      );
      const tokenSpy = vi
        .spyOn(network, 'getAddressBalanceForToken')
        .mockResolvedValue(265581961n);

      const result = await chain.getAddressAssets(testUtils.lockAddress);

      expect(result).toEqual({
        nativeToken: 6462447541163n,
        tokens: [{ id: testData.kbUsdc, value: 265581961n }],
      });
      expect(tokenSpy).toHaveBeenCalledWith(
        testUtils.lockAddress,
        testData.kbUsdc,
      );
    });

    /**
     * @target KadenaChain.getAddressAssets should fetch only the requested
     * tokens
     * @dependencies
     * @scenario
     * - mock network balances
     * - run test with an empty token list
     * - check returned value
     * - check if function got called
     * @expected
     * - tokens should be empty
     * - token balance should not be fetched
     */
    it('should fetch only the requested tokens', async () => {
      const { chain, network } = await testUtils.generateChain();
      vi.spyOn(network, 'getAddressBalanceForNativeToken').mockResolvedValue(
        1000n,
      );
      const tokenSpy = vi.spyOn(network, 'getAddressBalanceForToken');

      const result = await chain.getAddressAssets(testUtils.lockAddress, []);

      expect(result).toEqual({ nativeToken: 1n, tokens: [] });
      expect(tokenSpy).not.toHaveBeenCalled();
    });

    /**
     * @target KadenaChain.getAddressAssets should return empty assets for
     * empty address
     * @dependencies
     * @scenario
     * - run test with empty address
     * - check returned value
     * @expected
     * - it should be empty assets
     */
    it('should return empty assets for empty address', async () => {
      const { chain } = await testUtils.generateChain();

      const result = await chain.getAddressAssets('');

      expect(result).toEqual(testUtils.emptyAssets());
    });
  });

  describe('verifyLockTransactionExtraConditions', () => {
    /**
     * @target KadenaChain.verifyLockTransactionExtraConditions should
     * return true only for a successful transaction
     * @dependencies
     * @scenario
     * - run test with the lock sample and with a failed copy of it
     * - check returned value
     * @expected
     * - it should return true for the successful transaction
     * - it should return false for the failed transaction
     */
    it('should return true only for a successful transaction', async () => {
      const { chain } = await testUtils.generateChain();
      const tx = structuredClone(testData.lockSampleTx) as Parameters<
        typeof chain.verifyLockTransactionExtraConditions
      >[0];

      expect(
        await chain.verifyLockTransactionExtraConditions(
          tx,
          testData.lockSampleBlock,
        ),
      ).toEqual(true);
      expect(
        await chain.verifyLockTransactionExtraConditions(
          { ...tx, status: 'failure' },
          testData.lockSampleBlock,
        ),
      ).toEqual(false);
    });
  });

  describe('verifyEvent', () => {
    const feeConfig = {
      bridgeFee: 0n,
      networkFee: 0n,
      feeRatio: 0n,
      rsnRatio: 0n,
      rsnRatioDivisor: 1n,
      feeRatioDivisor: 10000n,
    };
    const event = {
      height: 100,
      fromChain: 'kadena',
      toChain: 'ergo',
      fromAddress:
        'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
      toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
      amount: '125500000000',
      bridgeFee: '3000000',
      networkFee: '1000000',
      sourceChainTokenId: 'kda',
      targetChainTokenId:
        'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
      sourceTxId: testData.lockSampleTx.hash,
      sourceChainHeight: testData.lockSampleBlock.height,
      sourceBlockId: testData.lockSampleBlock.hash,
      WIDsHash: 'hash',
      WIDsCount: 5,
    };
    const generateLockChain = async () => {
      const network = new TestKadenaNetwork();
      const chain = new KadenaChain(
        network,
        {
          ...testUtils.configs,
          addresses: {
            ...testUtils.configs.addresses,
            lock: testData.lockSampleAddress,
          },
        },
        await testUtils.generateTokenMap(),
        testUtils.mockedSignMediator,
      );
      vi.spyOn(network, 'getBlockTransactionIds').mockResolvedValue([
        'other-tx',
        testData.lockSampleTx.hash,
      ]);
      vi.spyOn(network, 'getTransaction').mockResolvedValue(
        structuredClone(testData.lockSampleTx) as Awaited<
          ReturnType<typeof network.getTransaction>
        >,
      );
      vi.spyOn(network, 'getBlockInfo').mockResolvedValue(
        testData.lockSampleBlock,
      );
      return chain;
    };

    /**
     * @target KadenaChain.verifyEvent should return true when the event
     * matches a lock transaction simulated by a mainnet node
     * @dependencies
     * @scenario
     * - mock network to return the lock sample and its block
     * - run test with the event of the lock sample
     * - check returned value
     * @expected
     * - it should return true
     */
    it('should return true when the event matches a lock transaction simulated by a mainnet node', async () => {
      const chain = await generateLockChain();

      const result = await chain.verifyEvent(event, feeConfig);

      expect(result).toEqual(true);
    });

    /**
     * @target KadenaChain.verifyEvent should return false when a field of
     * the event differs from the lock transaction
     * @dependencies
     * @scenario
     * - mock network to return the lock sample and its block
     * - run test for each changed field (amount, target address, sender,
     *   token, fee, height)
     * - check returned value
     * @expected
     * - it should return false
     */
    it.each([
      ['amount', { amount: '125500000001' }],
      [
        'toAddress',
        { toAddress: '9hZxV3YNSfbCqS6GEses7DhAVSatvaoNtdsiNvkimPGG2c8fzkG' },
      ],
      ['fromAddress', { fromAddress: `k:${'ee'.repeat(32)}` }],
      ['sourceChainTokenId', { sourceChainTokenId: testData.kbUsdc }],
      ['bridgeFee', { bridgeFee: '1' }],
      ['sourceChainHeight', { sourceChainHeight: 1 }],
    ])(
      'should return false when a field of the event differs from the lock transaction (%s)',
      async (_name, change) => {
        const chain = await generateLockChain();

        const result = await chain.verifyEvent(
          { ...event, ...change },
          feeConfig,
        );

        expect(result).toEqual(false);
      },
    );

    /**
     * @target KadenaChain.verifyEvent should return false when the lock
     * transaction has failed
     * @dependencies
     * @scenario
     * - mock network to return a failed copy of the lock sample
     * - run test
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should return false when the lock transaction has failed', async () => {
      const chain = await generateLockChain();
      vi.spyOn(chain.network, 'getTransaction').mockResolvedValue({
        ...(structuredClone(testData.lockSampleTx) as Awaited<
          ReturnType<typeof chain.network.getTransaction>
        >),
        status: 'failure',
      });

      const result = await chain.verifyEvent(event, feeConfig);

      expect(result).toEqual(false);
    });
  });

  describe('isTxInMempool', () => {
    /**
     * @target KadenaChain.isTxInMempool should always return false
     * @dependencies
     * @scenario
     * - run test
     * - check returned value
     * @expected
     * - it should return false
     */
    it('should always return false', async () => {
      const { chain } = await testUtils.generateChain();

      expect(await chain.isTxInMempool('tx')).toEqual(false);
    });
  });
});
