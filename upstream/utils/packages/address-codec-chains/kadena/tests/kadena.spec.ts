import {
  decodeKadenaAddress,
  encodeKadenaAddress,
  UnsupportedAddressError,
  validateKadenaAddress,
} from '../lib';
import * as testData from './testData';

describe('encodeKadenaAddress', () => {
  /**
   * @target `encodeKadenaAddress` should encode Kadena address successfully
   * @dependencies
   * @scenario
   * - run test
   * - check returned value
   * @expected
   * - it should be public key of given address in hex
   */
  it('should encode Kadena address successfully', () => {
    const res = encodeKadenaAddress(testData.kadenaAddress);
    expect(res).toEqual(testData.encodedKadenaAddress);
  });

  /**
   * @target `encodeKadenaAddress` should throw error when address is not
   * a single-key account
   * @dependencies
   * @scenario
   * - run test for each invalid address and expect exception thrown
   * @expected
   * - it should throw UnsupportedAddressError
   */
  it.each(Object.entries(testData.invalidAddresses))(
    'should throw error when address is not a single-key account (%s)',
    (_name, address) => {
      expect(() => {
        encodeKadenaAddress(address);
      }).toThrow(UnsupportedAddressError);
    },
  );
});

describe('decodeKadenaAddress', () => {
  /**
   * @target `decodeKadenaAddress` should decode Kadena address successfully
   * @dependencies
   * @scenario
   * - run test
   * - check returned value
   * @expected
   * - it should be the single-key account of the public key
   */
  it('should decode Kadena address successfully', () => {
    const res = decodeKadenaAddress(testData.encodedKadenaAddress);
    expect(res).toEqual(testData.kadenaAddress);
  });

  /**
   * @target `decodeKadenaAddress` should return the original address when
   * decoding an encoded address
   * @dependencies
   * @scenario
   * - encode then decode the address
   * - check returned value
   * @expected
   * - it should be the original address
   */
  it('should return the original address when decoding an encoded address', () => {
    const res = decodeKadenaAddress(
      encodeKadenaAddress(testData.kadenaAddress),
    );
    expect(res).toEqual(testData.kadenaAddress);
  });

  /**
   * @target `decodeKadenaAddress` should throw error when encoded address
   * is not a 32-byte lowercase hex string
   * @dependencies
   * @scenario
   * - run test for each invalid encoded address and expect exception thrown
   * @expected
   * - it should throw UnsupportedAddressError
   */
  it.each(Object.entries(testData.invalidEncodedAddresses))(
    'should throw error when encoded address is not a 32-byte lowercase hex string (%s)',
    (_name, encodedAddress) => {
      expect(() => {
        decodeKadenaAddress(encodedAddress);
      }).toThrow(UnsupportedAddressError);
    },
  );
});

describe('validateKadenaAddress', () => {
  /**
   * @target `validateKadenaAddress` should not throw error for a valid
   * single-key account
   * @dependencies
   * @scenario
   * - run test
   * @expected
   * - it should not throw any error
   */
  it('should not throw error for a valid single-key account', () => {
    expect(() => {
      validateKadenaAddress(testData.kadenaAddress);
    }).not.toThrow();
  });

  /**
   * @target `validateKadenaAddress` should throw error when address is not
   * a single-key account
   * @dependencies
   * @scenario
   * - run test for each invalid address and expect exception thrown
   * @expected
   * - it should throw UnsupportedAddressError
   */
  it.each(Object.entries(testData.invalidAddresses))(
    'should throw error when address is not a single-key account (%s)',
    (_name, address) => {
      expect(() => {
        validateKadenaAddress(address);
      }).toThrow(UnsupportedAddressError);
    },
  );
});
