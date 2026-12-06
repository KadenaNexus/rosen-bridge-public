import { TokenMap } from '@rosen-bridge/tokens';

import { KadenaRosenExtractor } from '../../../lib';
import TestUtils from '../testUtils';
import * as testData from './testData';

describe('KadenaRosenExtractor', () => {
  const tokenMap = new TokenMap();
  let extractor: KadenaRosenExtractor;

  beforeAll(async () => {
    await tokenMap.updateConfigByJson(TestUtils.tokens);
    extractor = new KadenaRosenExtractor(testData.lockAddress, tokenMap);
  });

  describe('get', () => {
    /**
     * @target `KadenaRosenExtractor.get` should extract rosenData from
     * KDA locking tx successfully
     * @dependencies
     * @scenario
     * - mock a valid KDA lock transaction and serialize it
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be correct
     */
    it('should extract rosenData from KDA locking tx successfully', () => {
      const result = extractor.get(
        JSON.stringify(testData.transactions.kdaLock),
      );

      expect(result).toStrictEqual(testData.rosenData.kdaLock);
    });

    /**
     * @target `KadenaRosenExtractor.get` should extract rosenData from
     * token locking tx successfully
     * @dependencies
     * @scenario
     * - mock a valid token lock transaction and serialize it
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be correct
     */
    it('should extract rosenData from token locking tx successfully', () => {
      const result = extractor.get(
        JSON.stringify(testData.transactions.tokenLock),
      );

      expect(result).toStrictEqual(testData.rosenData.tokenLock);
    });

    /**
     * @target `KadenaRosenExtractor.get` should keep a 16-digit amount exact
     * after serialization
     * @dependencies
     * @scenario
     * - mock a valid KDA lock transaction with amount 6000.123456789012
     *   and serialize it
     * - run test
     * - check returned value
     * @expected
     * - extracted data should be correct
     */
    it('should keep a 16-digit amount exact after serialization', () => {
      const result = extractor.get(
        JSON.stringify(testData.transactions.kdaLock16Digits),
      );

      expect(result).toStrictEqual(testData.rosenData.kdaLock16Digits);
    });

    /**
     * @target `KadenaRosenExtractor.get` should return undefined when
     * transaction has no rosen data
     * @dependencies
     * @scenario
     * - mock a transfer to the lock address without rosen data and
     *   serialize it
     * - run test
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when transaction has no rosen data', () => {
      const result = extractor.get(
        JSON.stringify(testData.transactions.noRosenData),
      );

      expect(result).toBeUndefined();
    });

    /**
     * @target `KadenaRosenExtractor.get` should return undefined when
     * transaction is not in KadenaTx format
     * @dependencies
     * @scenario
     * - run test with a JSON object of another format
     * - check returned value
     * @expected
     * - it should return undefined
     */
    it('should return undefined when transaction is not in KadenaTx format', () => {
      expect(extractor.get(JSON.stringify({ id: 'tx' }))).toBeUndefined();
      expect(extractor.get('null')).toBeUndefined();
    });

    /**
     * @target `KadenaRosenExtractor.get` should throw error when transaction
     * is not valid JSON
     * @dependencies
     * @scenario
     * - run test with a broken JSON and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when transaction is not valid JSON', () => {
      expect(() => {
        extractor.get('{not-json');
      }).toThrow(Error);
    });
  });
});
