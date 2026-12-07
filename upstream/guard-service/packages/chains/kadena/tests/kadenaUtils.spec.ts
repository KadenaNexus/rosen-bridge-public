/* eslint-disable @typescript-eslint/no-explicit-any */
import { TransactionFormatError } from '@rosen-chains/abstract-chain';

import { KadenaUtils, Serializer } from '../lib';
import * as testData from './testData';
import * as testUtils from './testUtils';

const getDecimals = (module: string) => (module === 'coin' ? 12 : 6);

describe('KadenaUtils', () => {
  describe('hashCommand', () => {
    /**
     * @target KadenaUtils.hashCommand should return the transaction id of
     * a mainnet transaction
     * @dependencies
     * @scenario
     * - run test on the command of a mainnet transaction
     * - check returned value
     * @expected
     * - it should be the hash returned by the node
     */
    it('should return the transaction id of a mainnet transaction', () => {
      const result = KadenaUtils.hashCommand(testData.mainnetCommand.cmd);

      expect(result).toEqual(testData.mainnetCommand.hash);
    });
  });

  describe('formatDecimal', () => {
    /**
     * @target KadenaUtils.formatDecimal should format amounts as Pact
     * decimal literals
     * @dependencies
     * @scenario
     * - run test for each amount
     * - check returned value
     * @expected
     * - it should have a fraction part and no needless trailing zeros
     */
    it.each([
      [1500000n, 6, '1.5'],
      [3000000n, 6, '3.0'],
      [1n, 12, '0.000000000001'],
      [6000123456789012n, 12, '6000.123456789012'],
      [123456789012345678901234567890n, 12, '123456789012345678.90123456789'],
      [7n, 0, '7.0'],
      [100000n, 12, '0.0000001'],
    ])(
      'should format amounts as Pact decimal literals (%s, %s)',
      (amount, decimals, expected) => {
        expect(KadenaUtils.formatDecimal(amount, decimals)).toEqual(expected);
      },
    );

    /**
     * @target KadenaUtils.formatDecimal should throw error when amount is
     * negative
     * @dependencies
     * @scenario
     * - run test and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when amount is negative', () => {
      expect(() => KadenaUtils.formatDecimal(-1n, 12)).toThrow(Error);
    });
  });

  describe('parseDecimal', () => {
    /**
     * @target KadenaUtils.parseDecimal should be the inverse of formatDecimal
     * @dependencies
     * @scenario
     * - format then parse each amount
     * - check returned value
     * @expected
     * - it should be the original amount
     */
    it.each([
      [1500000n, 6],
      [3000000n, 6],
      [1n, 12],
      [6000123456789012n, 12],
      [123456789012345678901234567890n, 12],
      [7n, 0],
    ])(
      'should be the inverse of formatDecimal (%s, %s)',
      (amount, decimals) => {
        const result = KadenaUtils.parseDecimal(
          KadenaUtils.formatDecimal(amount, decimals),
          decimals,
        );

        expect(result).toEqual(amount);
      },
    );

    /**
     * @target KadenaUtils.parseDecimal should throw error when the text is
     * not a plain decimal of the token
     * @dependencies
     * @scenario
     * - run test for each text and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it.each([
      ['0.0000001', 6],
      ['-1.0', 6],
      ['1e-6', 6],
      ['1.', 6],
      ['.5', 6],
      ['01.5', 6],
      ['', 6],
    ])(
      'should throw error when the text is not a plain decimal of the token (%s)',
      (text, decimals) => {
        expect(() => KadenaUtils.parseDecimal(text, decimals)).toThrow(
          TransactionFormatError,
        );
      },
    );
  });

  describe('buildPaymentCommand', () => {
    /**
     * @target KadenaUtils.buildPaymentCommand should build the command
     * which was simulated successfully by a mainnet node
     * @dependencies
     * @scenario
     * - run test with the parameters of the simulated commands
     * - check returned value
     * @expected
     * - the commands and their hashes should be exactly the simulated ones
     */
    it('should build the command which was simulated successfully by a mainnet node', () => {
      const base = {
        networkId: 'mainnet01',
        chainId: '2',
        sender: testData.goldenSender,
        receiver: testData.goldenReceiver,
        gasLimit: 2500n,
        gasPrice: 100000n,
        ttl: 28800,
        creationTime: testData.goldenCreationTime,
        nonce: `rosen:${testData.eventId}:0`,
      };

      const kdaCommand = KadenaUtils.buildPaymentCommand({
        ...base,
        transfers: [{ module: 'coin', amount: 1234567890123n, decimals: 12 }],
      });
      const kdaAndTokenCommand = KadenaUtils.buildPaymentCommand({
        ...base,
        transfers: [
          { module: 'coin', amount: 1000000000000n, decimals: 12 },
          { module: testData.kbUsdc, amount: 2000001n, decimals: 6 },
        ],
      });

      expect(kdaCommand).toEqual(testData.goldenKdaCommand.cmd);
      expect(KadenaUtils.hashCommand(kdaCommand)).toEqual(
        testData.goldenKdaCommand.hash,
      );
      expect(kdaAndTokenCommand).toEqual(testData.goldenKdaAndTokenCommand.cmd);
      expect(KadenaUtils.hashCommand(kdaAndTokenCommand)).toEqual(
        testData.goldenKdaAndTokenCommand.hash,
      );
    });

    /**
     * @target KadenaUtils.buildPaymentCommand should throw error when
     * parameters are invalid
     * @dependencies
     * @scenario
     * - run test for each invalid parameter and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it.each([
      ['no transfer', { transfers: [] }],
      [
        'zero amount',
        { transfers: [{ module: 'coin', amount: 0n, decimals: 12 }] },
      ],
      [
        'same module twice',
        {
          transfers: [
            { module: 'coin', amount: 1n, decimals: 12 },
            { module: 'coin', amount: 2n, decimals: 12 },
          ],
        },
      ],
      [
        'module name with code',
        {
          transfers: [
            {
              module: 'coin.transfer "a" "b" 1.0)(coin',
              amount: 1n,
              decimals: 12,
            },
          ],
        },
      ],
      ['receiver which is not a single-key account', { receiver: 'alice' }],
      ['receiver with a quote', { receiver: `k:${'ab'.repeat(31)}a"` }],
      ['sender which is not a single-key account', { sender: 'bridge' }],
      ['receiver which is the sender', { receiver: testUtils.lockAddress }],
      ['zero gas price', { gasPrice: 0n }],
    ])(
      'should throw error when parameters are invalid (%s)',
      (_name, override) => {
        expect(() =>
          KadenaUtils.buildPaymentCommand(testUtils.paymentParams(override)),
        ).toThrow(TransactionFormatError);
      },
    );
  });

  describe('parsePaymentCommand', () => {
    /**
     * @target KadenaUtils.parsePaymentCommand should return the parameters
     * of a payment command
     * @dependencies
     * @scenario
     * - run test on the simulated command with two transfers
     * - check returned value
     * @expected
     * - it should be the parameters the command was built with
     */
    it('should return the parameters of a payment command', () => {
      const result = KadenaUtils.parsePaymentCommand(
        testData.goldenKdaAndTokenCommand.cmd,
        getDecimals,
      );

      expect(result).toEqual({
        networkId: 'mainnet01',
        chainId: '2',
        sender: testData.goldenSender,
        receiver: testData.goldenReceiver,
        transfers: [
          { module: 'coin', amount: 1000000000000n, decimals: 12 },
          { module: testData.kbUsdc, amount: 2000001n, decimals: 6 },
        ],
        gasLimit: 2500n,
        gasPrice: 100000n,
        ttl: 28800,
        creationTime: testData.goldenCreationTime,
        nonce: `rosen:${testData.eventId}:0`,
      });
    });

    /**
     * @target KadenaUtils.parsePaymentCommand should throw error when the
     * command is changed in any way
     * @dependencies
     * @scenario
     * - change the simulated command (extra code, other code, extra data,
     *   extra signer, extra capability, different key order, whitespace,
     *   amount with trailing zero, extra field)
     * - run test for each and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it.each([
      [
        'extra code',
        (c: any) => {
          c.payload.exec.code += `\n(coin.transfer "${testData.goldenSender}" "k:${'ee'.repeat(32)}" 5.0)`;
        },
      ],
      [
        'other function',
        (c: any) => {
          c.payload.exec.code = c.payload.exec.code.replace(
            'coin.transfer-create',
            'coin.transfer-crosschain',
          );
        },
      ],
      [
        'other receiver in code',
        (c: any) => {
          c.payload.exec.code = c.payload.exec.code.replace(
            `"${testData.goldenReceiver}" (read-keyset`,
            `"k:${'ee'.repeat(32)}" (read-keyset`,
          );
        },
      ],
      [
        'other amount in code',
        (c: any) => {
          c.payload.exec.code = c.payload.exec.code.replace(' 1.0)', ' 9.0)');
        },
      ],
      [
        'other guard for the receiver',
        (c: any) => {
          c.payload.exec.data['receiver-guard'].keys = ['ee'.repeat(32)];
        },
      ],
      [
        'weaker predicate for the receiver',
        (c: any) => {
          c.payload.exec.data['receiver-guard'].pred = 'keys-any';
        },
      ],
      [
        'extra data',
        (c: any) => {
          c.payload.exec.data.extra = 1;
        },
      ],
      [
        'extra signer',
        (c: any) => {
          c.signers.push({ pubKey: 'ee'.repeat(32) });
        },
      ],
      [
        'extra capability',
        (c: any) => {
          c.signers[0].clist.push({
            name: 'coin.ROTATE',
            args: [testData.goldenSender],
          });
        },
      ],
      [
        'signer without capabilities',
        (c: any) => {
          delete c.signers[0].clist;
        },
      ],
      [
        'continuation payload',
        (c: any) => {
          c.payload = {
            cont: {
              pactId: 'id',
              step: 1,
              rollback: false,
              data: {},
              proof: null,
            },
          };
        },
      ],
      [
        'extra field',
        (c: any) => {
          c.verifiers = [];
        },
      ],
      [
        'amount with trailing zero',
        (c: any) => {
          c.signers[0].clist[2].args[2].decimal = '2.0000010';
        },
      ],
      [
        'gas price as text',
        (c: any) => {
          c.meta.gasPrice = '1e-7';
        },
      ],
      [
        'fractional gas limit',
        (c: any) => {
          c.meta.gasLimit = 2500.5;
        },
      ],
    ])(
      'should throw error when the command is changed in any way (%s)',
      (_name, change) => {
        const command = JSON.parse(testData.goldenKdaAndTokenCommand.cmd);
        change(command);

        expect(() =>
          KadenaUtils.parsePaymentCommand(JSON.stringify(command), getDecimals),
        ).toThrow(TransactionFormatError);
      },
    );

    /**
     * @target KadenaUtils.parsePaymentCommand should throw error when the
     * text of the command differs only in formatting
     * @dependencies
     * @scenario
     * - reformat the simulated command (indentation, different key order)
     * - run test for each and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it('should throw error when the text of the command differs only in formatting', () => {
      const command = JSON.parse(testData.goldenKdaAndTokenCommand.cmd);
      const indented = JSON.stringify(command, null, 1);
      const reordered = JSON.stringify({
        nonce: command.nonce,
        meta: command.meta,
        signers: command.signers,
        payload: command.payload,
        networkId: command.networkId,
      });

      expect(() =>
        KadenaUtils.parsePaymentCommand(indented, getDecimals),
      ).toThrow(TransactionFormatError);
      expect(() =>
        KadenaUtils.parsePaymentCommand(reordered, getDecimals),
      ).toThrow(TransactionFormatError);
    });

    /**
     * @target KadenaUtils.parsePaymentCommand should throw error when the
     * command is not a payment command
     * @dependencies
     * @scenario
     * - run test on a mainnet transfer command, broken JSON and non-objects
     *   and expect exception thrown
     * @expected
     * - it should throw TransactionFormatError
     */
    it('should throw error when the command is not a payment command', () => {
      for (const cmd of [
        testData.mainnetCommand.cmd,
        '{not-json',
        'null',
        '[]',
        '"text"',
        '{}',
      ])
        expect(() => KadenaUtils.parsePaymentCommand(cmd, getDecimals)).toThrow(
          TransactionFormatError,
        );
    });
  });

  describe('verifySignature', () => {
    /**
     * @target KadenaUtils.verifySignature should verify a signature of
     * the key
     * @dependencies
     * @scenario
     * - sign a message with the test key
     * - run test with the signature, a changed signature and another message
     * - check returned value
     * @expected
     * - it should be true only for the right signature and message
     */
    it('should verify a signature of the key', () => {
      const message = KadenaUtils.hashCommandBytes(
        testData.goldenKdaCommand.cmd,
      );
      const signature = testUtils.signWithLockKey(message);
      const changed = (signature[0] === 'a' ? 'b' : 'a') + signature.slice(1);

      expect(
        KadenaUtils.verifySignature(
          testUtils.lockPublicKey,
          message,
          signature,
        ),
      ).toEqual(true);
      expect(
        KadenaUtils.verifySignature(testUtils.lockPublicKey, message, changed),
      ).toEqual(false);
      expect(
        KadenaUtils.verifySignature(
          testUtils.lockPublicKey,
          KadenaUtils.hashCommandBytes(testData.goldenKdaAndTokenCommand.cmd),
          signature,
        ),
      ).toEqual(false);
      expect(
        KadenaUtils.verifySignature(testUtils.lockPublicKey, message, 'zz'),
      ).toEqual(false);
    });
  });
});

describe('Serializer', () => {
  /**
   * @target Serializer should return the same command after serialization
   * and deserialization
   * @dependencies
   * @scenario
   * - serialize then deserialize a command with and without signature
   * - check returned value
   * @expected
   * - it should be the original command
   */
  it('should return the same command after serialization and deserialization', () => {
    const unsigned = { ...testData.goldenKdaCommand, sigs: [] };
    const signed = { ...testData.goldenKdaCommand, sigs: [{ sig: 'ab' }] };

    expect(Serializer.deserialize(Serializer.serialize(unsigned))).toEqual(
      unsigned,
    );
    expect(Serializer.deserialize(Serializer.serialize(signed))).toEqual(
      signed,
    );
  });

  /**
   * @target Serializer.deserialize should throw error when bytes are not
   * a serialized command
   * @dependencies
   * @scenario
   * - run test on invalid inputs and expect exception thrown
   * @expected
   * - it should throw Error
   */
  it('should throw error when bytes are not a serialized command', () => {
    for (const text of [
      'not-json',
      'null',
      '{"cmd":"c","hash":"h"}',
      '{"cmd":1,"hash":"h","sigs":[]}',
      '{"cmd":"c","hash":"h","sigs":[{"sig":1}]}',
    ])
      expect(() =>
        Serializer.deserialize(Uint8Array.from(Buffer.from(text, 'utf-8'))),
      ).toThrow(Error);
  });
});
