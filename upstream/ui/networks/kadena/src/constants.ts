/**
 * the Kadena chain that holds the bridge wallet. All bridge activity
 * happens on this one chain
 */
export const DEFAULT_CHAIN_ID = '2';

export const DEFAULT_NETWORK_ID = 'mainnet01';

/**
 * the module of the native coin. Its token id in the Rosen token map is
 * the native token of the network (`kda`)
 */
export const NATIVE_MODULE = 'coin';

/**
 * id of KDA in the Rosen token map
 */
export const NATIVE_TOKEN_ID = 'kda';

export const NATIVE_DECIMALS = 12;

/**
 * a lock is a single transfer and uses about 260 gas. Unused gas is
 * refunded by the chain
 */
export const GAS_LIMIT = 2500;

/**
 * KDA per unit of gas
 */
export const GAS_PRICE = 0.00000001;

/**
 * the most a lock can cost, in the smallest unit of KDA
 * (GAS_LIMIT * GAS_PRICE = 0.000025 KDA)
 */
export const MAX_GAS_COST = 25_000_000n;

/**
 * seconds a lock command stays valid. It covers the time the user needs
 * to read and approve the request in the wallet
 */
export const TTL = 900;

/**
 * seconds the creation time is set back, so a node whose clock is
 * slightly behind this server still accepts the command
 */
export const CREATION_TIME_MARGIN = 60;

/**
 * seconds the creation time of a lock built by the server may differ from
 * the clock of the browser that checks it
 */
export const MAX_CLOCK_DIFFERENCE = 600;
