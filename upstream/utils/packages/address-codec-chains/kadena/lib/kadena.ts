import { KADENA_CHAIN } from './const';
import { UnsupportedAddressError } from './types';

const ACCOUNT_PREFIX = 'k:';
const PUBLIC_KEY_REGEX = /^[0-9a-f]{64}$/;

/**
 * encodes address of Kadena chain to hex string
 *  only single-key accounts (`k:` + ed25519 public key) are supported
 *  the encoded address is the 32-byte public key in hex
 * @param address
 */
export const encodeKadenaAddress = (address: string): string => {
  validateKadenaAddress(address);
  return address.slice(ACCOUNT_PREFIX.length);
};

/**
 * decodes address of Kadena chain
 *  throws error if encoded address is not a 32-byte lowercase hex string
 * @param encodedAddress
 */
export const decodeKadenaAddress = (encodedAddress: string): string => {
  if (!PUBLIC_KEY_REGEX.test(encodedAddress))
    throw new UnsupportedAddressError(
      KADENA_CHAIN,
      encodedAddress,
      'encoded address should be a 32-byte lowercase hex string',
    );
  return ACCOUNT_PREFIX + encodedAddress;
};

/**
 * validates address of Kadena chain
 *  throws error if address is not a single-key (`k:`) account
 * @param address
 */
export const validateKadenaAddress = (address: string): void => {
  if (!address.startsWith(ACCOUNT_PREFIX))
    throw new UnsupportedAddressError(
      KADENA_CHAIN,
      address,
      'only single-key (k:) accounts are supported',
    );
  if (!PUBLIC_KEY_REGEX.test(address.slice(ACCOUNT_PREFIX.length)))
    throw new UnsupportedAddressError(
      KADENA_CHAIN,
      address,
      'public key should be a 32-byte lowercase hex string',
    );
};
