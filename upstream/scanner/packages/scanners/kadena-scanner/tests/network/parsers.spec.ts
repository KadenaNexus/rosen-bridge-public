import { describe, it, expect } from 'vitest';

import {
  decodeBase64Url,
  normalizePactValue,
  parseBlockHeader,
  parseTransaction,
} from '../../lib/network/parsers';
import * as testData from '../testData';

const encode = (value: string) =>
  Buffer.from(value, 'utf-8').toString('base64url');

describe('parseTransaction', () => {
  /**
   * @target `parseTransaction` should parse transactions of a block
   * successfully
   * @dependencies
   * @scenario
   * - run test for each transaction of the block
   * - check returned value
   * @expected
   * - it should be expected transactions
   */
  it('should parse transactions of a block successfully', () => {
    const result = testData.payloadOutputsResponse.transactions.map(
      ([transaction, output]) => parseTransaction(transaction, output),
    );

    expect(result).toEqual(testData.transactions);
  });

  /**
   * @target `parseTransaction` should keep the signed command unchanged
   * @dependencies
   * @scenario
   * - run test
   * - compare the command with the one in the encoded transaction
   * @expected
   * - it should be exactly the same string
   */
  it('should keep the signed command unchanged', () => {
    const [transaction, output] =
      testData.payloadOutputsResponse.transactions[1];

    const result = parseTransaction(transaction, output);

    expect(result.cmd).toEqual(JSON.parse(decodeBase64Url(transaction)).cmd);
  });

  /**
   * @target `parseTransaction` should keep integers larger than the safe
   * integer range exact
   * @dependencies
   * @scenario
   * - run test on a transaction with a 21-digit integer in its events
   * - check returned value
   * @expected
   * - the integer should be exact
   */
  it('should keep integers larger than the safe integer range exact', () => {
    const [transaction, output] =
      testData.payloadOutputsResponse.transactions[0];

    const result = parseTransaction(transaction, output);

    expect(result.events[1].params).toEqual([{ int: '611366061696387035754' }]);
  });

  /**
   * @target `parseTransaction` should convert numbers in scientific notation
   * to plain notation
   * @dependencies
   * @scenario
   * - run test on a transaction with amount 1.32e-4 in its events
   * - check returned value
   * @expected
   * - the amount should be 0.000132
   */
  it('should convert numbers in scientific notation to plain notation', () => {
    const [transaction, output] =
      testData.payloadOutputsResponse.transactions[0];

    const result = parseTransaction(transaction, output);

    expect(result.events[0].params[2]).toEqual({ decimal: '0.000132' });
  });

  /**
   * @target `parseTransaction` should keep decimals with more than 17
   * significant digits exact
   * @dependencies
   * @scenario
   * - run test on a transaction with a 19-digit decimal in its events
   * - check returned value
   * @expected
   * - the decimal should be exact
   */
  it('should keep decimals with more than 17 significant digits exact', () => {
    const [transaction, output] =
      testData.payloadOutputsResponse.transactions[4];

    const result = parseTransaction(transaction, output);

    expect(result.events[2].params[1]).toEqual({
      decimal: '1499090.354508001816',
    });
  });

  /**
   * @target `parseTransaction` should parse a failed transaction successfully
   * @dependencies
   * @scenario
   * - run test
   * - check returned value
   * @expected
   * - status should be failure and txId should be null
   * - events should only contain the gas payment
   */
  it('should parse a failed transaction successfully', () => {
    const result = parseTransaction(
      testData.failedTransactionEncoded,
      testData.failedOutputEncoded,
    );

    expect(result).toEqual(testData.failedTransaction);
    expect(result.status).toEqual('failure');
    expect(result.txId).toBeNull();
    expect(result.events.length).toEqual(1);
  });

  /**
   * @target `parseTransaction` should throw error when output belongs to
   * another transaction
   * @dependencies
   * @scenario
   * - run test with the output of another transaction and expect exception
   *   thrown
   * @expected
   * - it should throw Error
   */
  it('should throw error when output belongs to another transaction', () => {
    const transactions = testData.payloadOutputsResponse.transactions;

    expect(() => {
      parseTransaction(transactions[1][0], transactions[2][1]);
    }).toThrow(Error);
  });

  /**
   * @target `parseTransaction` should throw error when status is unexpected
   * @dependencies
   * @scenario
   * - run test with an output with unknown status and expect exception thrown
   * @expected
   * - it should throw Error
   */
  it('should throw error when status is unexpected', () => {
    const transaction = encode(
      JSON.stringify({ hash: 'h', cmd: '{}', sigs: [] }),
    );
    const output = encode(
      JSON.stringify({ reqKey: 'h', gas: 1, result: { status: 'unknown' } }),
    );

    expect(() => {
      parseTransaction(transaction, output);
    }).toThrow(Error);
  });
});

describe('normalizePactValue', () => {
  /**
   * @target `normalizePactValue` should keep the kind of tagged numbers
   * @dependencies
   * @scenario
   * - run test with tagged integer and decimal values
   * - check returned value
   * @expected
   * - integers and decimals should keep their tag with text content
   */
  it('should keep the kind of tagged numbers', () => {
    const result = normalizePactValue([
      { int: 5 },
      { decimal: '1499090.354508001816' },
      { decimal: '1.50' },
    ]);

    expect(result).toEqual([
      { int: '5' },
      { decimal: '1499090.354508001816' },
      { decimal: '1.5' },
    ]);
  });

  /**
   * @target `normalizePactValue` should keep strings, booleans, null and
   * nested objects
   * @dependencies
   * @scenario
   * - run test with a nested value
   * - check returned value
   * @expected
   * - only numbers should be converted
   */
  it('should keep strings, booleans, null and nested objects', () => {
    const result = normalizePactValue({
      account: 'k:abc',
      amount: 2,
      flag: true,
      none: null,
      guard: { pred: 'keys-all', keys: ['abc'] },
      refSpec: [{ name: 'coin', int: 'not-a-number' }],
    });

    expect(result).toEqual({
      account: 'k:abc',
      amount: { decimal: '2' },
      flag: true,
      none: null,
      guard: { pred: 'keys-all', keys: ['abc'] },
      refSpec: [{ name: 'coin', int: 'not-a-number' }],
    });
  });

  /**
   * @target `normalizePactValue` should not treat a text value under an
   * `int` key as a number when it is not numeric
   * @dependencies
   * @scenario
   * - run test with `{ int: 'abc' }`
   * - check returned value
   * @expected
   * - it should be returned unchanged
   */
  it('should not treat a text value under an `int` key as a number when it is not numeric', () => {
    const result = normalizePactValue({ int: 'abc' });

    expect(result).toEqual({ int: 'abc' });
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
    chainId: 2,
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
    expect(() => parseBlockHeader(binaryHeader.slice(0, -4))).toThrow(Error);
    expect(() => parseBlockHeader('AQAA')).toThrow(Error);
    expect(() => parseBlockHeader({ height: 1 })).toThrow(Error);
  });
});
