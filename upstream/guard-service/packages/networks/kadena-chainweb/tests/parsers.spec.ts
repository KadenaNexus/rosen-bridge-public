import { UnexpectedApiError } from '@rosen-chains/abstract-chain';

import {
  decimalToSmallestUnit,
  ExactJson,
  normalizePactValue,
  parseBlockHeader,
  parseTransaction,
} from '../lib';
import * as testData from './testData';

describe('parseTransaction', () => {
  /**
   * @target `parseTransaction` should parse transactions of a mainnet
   * block successfully
   * @dependencies
   * @scenario
   * - run test for each transaction of the block
   * - check returned value
   * @expected
   * - it should be expected transactions
   * - a 21-digit integer, a number in scientific notation and a 19-digit
   *   decimal of the block should be exact
   */
  it('should parse transactions of a mainnet block successfully', () => {
    const result = testData.payloadOutputsResponse.transactions.map(
      ([transaction, output]) => parseTransaction(transaction, output),
    );

    expect(result).toEqual(testData.transactions);
    expect(result[0].events[1].params).toEqual([
      { int: '611366061696387035754' },
    ]);
    expect(result[0].events[0].params[2]).toEqual({ decimal: '0.000132' });
    expect(result[4].events[2].params[1]).toEqual({
      decimal: '1499090.354508001816',
    });
  });

  /**
   * @target `parseTransaction` should throw error when output belongs to
   * another transaction
   * @dependencies
   * @scenario
   * - run test with the output of another transaction and expect exception
   *   thrown
   * @expected
   * - it should throw UnexpectedApiError
   */
  it('should throw error when output belongs to another transaction', () => {
    const transactions = testData.payloadOutputsResponse.transactions;

    expect(() => {
      parseTransaction(transactions[1][0], transactions[2][1]);
    }).toThrow(UnexpectedApiError);
  });
});

describe('decimalToSmallestUnit', () => {
  /**
   * @target `decimalToSmallestUnit` should convert node numbers exactly
   * @dependencies
   * @scenario
   * - parse each JSON text with the exact parser
   * - run test
   * - check returned value
   * @expected
   * - it should be the amount in the smallest unit
   */
  it.each([
    ['265.581961', 6, 265581961n],
    ['{"decimal":"69035.583992430000"}', 12, 69035583992430000n],
    ['6534.979913212371', 12, 6534979913212371n],
    ['1.0e-12', 12, 1n],
    [
      '{"decimal":"123456789012345678.123456789012"}',
      12,
      123456789012345678123456789012n,
    ],
    ['0', 12, 0n],
    ['{"int":7}', 0, 7n],
  ])('should convert node numbers exactly (%s)', (text, decimals, expected) => {
    expect(decimalToSmallestUnit(ExactJson.parse(text), decimals)).toEqual(
      expected,
    );
  });

  /**
   * @target `decimalToSmallestUnit` should throw error when the value is
   * not a number of the token
   * @dependencies
   * @scenario
   * - run test for each value and expect exception thrown
   * @expected
   * - it should throw UnexpectedApiError
   */
  it.each([
    ['0.0000001', 6],
    ['-1.5', 6],
    ['"1.5"', 6],
    ['null', 6],
    ['{"balance":1}', 6],
  ])(
    'should throw error when the value is not a number of the token (%s)',
    (text, decimals) => {
      expect(() =>
        decimalToSmallestUnit(ExactJson.parse(text), decimals),
      ).toThrow(UnexpectedApiError);
    },
  );
});

describe('normalizePactValue', () => {
  /**
   * @target `normalizePactValue` should convert only numbers
   * @dependencies
   * @scenario
   * - run test with a nested value
   * - check returned value
   * @expected
   * - numbers should be text with their kind, other values unchanged
   */
  it('should convert only numbers', () => {
    const result = normalizePactValue(
      ExactJson.parse(
        '{"account":"k:abc","amount":2.50,"count":{"int":5},"big":{"decimal":"1.10"},"flag":true,"none":null,"list":[1,"a"]}',
      ),
    );

    expect(result).toEqual({
      account: 'k:abc',
      amount: { decimal: '2.5' },
      count: { int: '5' },
      big: { decimal: '1.1' },
      flag: true,
      none: null,
      list: [{ decimal: '1' }, 'a'],
    });
  });
});

describe('parseBlockHeader', () => {
  // header of mainnet block 7460586 on chain 2, as the node returns it in
  // its default encoding and in object encoding
  const binaryHeader =
    'AQAAAAAAAAAwv6wQyGEGAMOKUa51JLQHxXv30DALz2VnGEmkaxScQrqXJOKFN10VAwAHAAAAcmRz0079PA_ZqeTR79Db_gaFboFgiN5J-8jFzLLkhOkMAAAAdojbT2IAvJcVhZ68Ngv4tmw1toudqj7nry6Q5pqDgxURAAAADTQbQ8b7WkCuZ-TGpWUXBa8Vz1qWuwsU2OffGiheeNOOqgg4Zr8e0_vshBoOROzpPr-Q7iEwyQzsAgAAAAAAAJL-D0PR3qbptObsvuMKk6hHS4eaNZNhms0OaGhOSpRqAgAAAJzJgx83moa-jVwCAAAAAAAAAAAAAAAAAAAAAAAAAAAA6tZxAAAAAAAFAAAADIfOmsdhBgAOSZjiJqkSC5Q5zlZ3V_CT_hQkddtsEvEtc43Xuq-0pC3H_9ZBVn7m';
  const expected = {
    hash: 'lDnOVndX8JP-FCR122wS8S1zjde6r7SkLcf_1kFWfuY',
    parent: 'w4pRrnUktAfFe_fQMAvPZWcYSaRrFJxCupck4oU3XRU',
    height: 7460586,
    creationTime: 1796361761374000,
    payloadHash: 'kv4PQ9Hepum05uy-4wqTqEdLh5o1k2GazQ5oaE5KlGo',
  };

  /**
   * @target `parseBlockHeader` should read a header in the default
   * (binary) encoding
   * @dependencies
   * @scenario
   * - run test with the binary header of a mainnet block
   * - check returned value
   * @expected
   * - it should be the hash, parent, height, creation time and payload
   *   hash which the node returns for the same block in object encoding
   */
  it('should read a header in the default (binary) encoding', () => {
    expect(parseBlockHeader(binaryHeader)).toEqual(expected);
  });

  /**
   * @target `parseBlockHeader` should read a header in object encoding
   * @dependencies
   * @scenario
   * - run test with the same header as an object with extra fields
   * - check returned value
   * @expected
   * - it should be the same fields
   */
  it('should read a header in object encoding', () => {
    const result = parseBlockHeader({
      ...expected,
      nonce: '797886068473481486',
      featureFlags: 1,
    });

    expect(result).toEqual(expected);
  });

  /**
   * @target `parseBlockHeader` should throw when the header has an
   * unexpected length or shape
   * @dependencies
   * @scenario
   * - run test with a truncated binary header, with text which is not a
   *   header and with an object without hash
   * @expected
   * - it should throw in all cases
   */
  it('should throw when the header has an unexpected length or shape', () => {
    expect(() => parseBlockHeader(binaryHeader.slice(0, -4))).toThrow(
      UnexpectedApiError,
    );
    expect(() => parseBlockHeader('AQAA')).toThrow(UnexpectedApiError);
    expect(() => parseBlockHeader({ height: 1 })).toThrow(UnexpectedApiError);
  });
});
