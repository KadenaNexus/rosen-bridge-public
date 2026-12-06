import type { RosenTokens } from '@rosen-bridge/tokens';

export const kadenaBridgeAddress =
  'k:a719ef6a5834728992b53b1d99af590c2f78e0ed15a4c40288c137987fbdcf18';

/**
 * KDA is native on Kadena with 12 decimals and wrapped on Ergo with 9, so
 * amounts inside the bridge are counted with 9 decimals. The second token
 * is native on Ergo and wrapped on Kadena.
 */
export const kadenaTokenMapConfig = [
  {
    ergo: {
      tokenId: '1c7435e608ab710c56bbe0f635e2a5e86ddf856f7d3d2d1d4dfefa62fbbfb9b4',
      name: 'rsKDA',
      decimals: 9,
      type: 'EIP-004',
      residency: 'wrapped',
      extra: {},
    },
    kadena: {
      tokenId: 'kda',
      name: 'KDA',
      decimals: 12,
      type: 'native',
      residency: 'native',
      extra: {},
    },
  },
  {
    ergo: {
      tokenId: '2c7435e608ab710c56bbe0f635e2a5e86ddf856f7d3d2d1d4dfefa62fbbfb9b4',
      name: 'TEST',
      decimals: 2,
      type: 'EIP-004',
      residency: 'native',
      extra: {},
    },
    kadena: {
      tokenId: 'free.rosen-test-token',
      name: 'rsTEST',
      decimals: 2,
      type: 'fungible-v2',
      residency: 'wrapped',
      extra: {},
    },
  },
] as unknown as RosenTokens;

export const localResponse = (data: unknown) => ({
  data: { gas: 100, result: { status: 'success', data: data } },
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
});

export const localFailureResponse = (message: string) => ({
  data: { gas: 100, result: { status: 'failure', error: { message: message } } },
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
});
