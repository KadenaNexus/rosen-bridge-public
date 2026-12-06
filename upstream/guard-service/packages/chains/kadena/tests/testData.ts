import { RosenTokens } from '@rosen-bridge/tokens';

export const kbUsdc = 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC';
export const eventId =
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

// KDA has 12 decimals on Kadena and 9 on Ergo: a wrapped value is the
// Kadena value divided by 1000. kb-USDC has 6 decimals on both chains.
export const tokens: RosenTokens = [
  {
    kadena: {
      tokenId: 'kda',
      name: 'KDA',
      decimals: 12,
      type: 'native',
      residency: 'native',
      extra: {},
    },
    ergo: {
      tokenId:
        'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
      name: 'rsKDA',
      decimals: 9,
      type: 'EIP-004',
      residency: 'wrapped',
      extra: {},
    },
  },
  {
    kadena: {
      tokenId: kbUsdc,
      name: 'kb-USDC',
      decimals: 6,
      type: 'fungible-v2',
      residency: 'native',
      extra: {},
    },
    ergo: {
      tokenId:
        '0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0',
      name: 'rsKbUSDC',
      decimals: 6,
      type: 'EIP-004',
      residency: 'wrapped',
      extra: {},
    },
  },
];

// a transaction of Kadena mainnet (chain 2, height 7453509) with its
// hash, as returned by a node
export const mainnetCommand = {
  cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer-create \\"k:5a2e47690d362883e905f2a64a1cfde72f89e24334295f1222fd346699d47f47\\" \\"k:d70371113e84a5e5216c2a24b7e245049712d2c3f0d93ac77a40caf37f0f8d75\\" (read-keyset \\"ks\\") 0.4114)","data":{"ks":{"keys":["d70371113e84a5e5216c2a24b7e245049712d2c3f0d93ac77a40caf37f0f8d75"],"pred":"keys-all"}}}},"signers":[{"pubKey":"5a2e47690d362883e905f2a64a1cfde72f89e24334295f1222fd346699d47f47","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5a2e47690d362883e905f2a64a1cfde72f89e24334295f1222fd346699d47f47","k:d70371113e84a5e5216c2a24b7e245049712d2c3f0d93ac77a40caf37f0f8d75",{"decimal":"0.4114"}]}]}],"meta":{"chainId":"2","sender":"k:5a2e47690d362883e905f2a64a1cfde72f89e24334295f1222fd346699d47f47","gasLimit":2500,"gasPrice":1e-8,"ttl":28800,"creationTime":1796149315},"nonce":"aog-2026-12-01T17-d70371113e84-1796149375839"}',
  hash: 'wrBXnsgoUNbaICIK0EPFPp-pSN_MMk3DTtCgqHwESYQ',
};

// payment commands in the fixed form of the bridge. A Kadena mainnet node
// simulated both of them successfully (the sender is an existing account)
export const goldenSender =
  'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725';
export const goldenReceiver =
  'k:abababababababababababababababababababababababababababababababab';
export const goldenCreationTime = 1796324201;
export const goldenKdaCommand = {
  cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer-create \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" \\"k:abababababababababababababababababababababababababababababababab\\" (read-keyset \\"receiver-guard\\") 1.234567890123)","data":{"receiver-guard":{"keys":["abababababababababababababababababababababababababababababababab"],"pred":"keys-all"}}}},"signers":[{"pubKey":"01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","k:abababababababababababababababababababababababababababababababab",{"decimal":"1.234567890123"}]}]}],"meta":{"chainId":"2","sender":"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","gasLimit":2500,"gasPrice":1e-7,"ttl":28800,"creationTime":1796324201},"nonce":"rosen:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:0"}',
  hash: 'KuYGysn7i8cE91fDACJY8HVTu3QcuxokchtU0lueD6Q',
};
export const goldenKdaAndTokenCommand = {
  cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer-create \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" \\"k:abababababababababababababababababababababababababababababababab\\" (read-keyset \\"receiver-guard\\") 1.0)\\n(n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.transfer-create \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" \\"k:abababababababababababababababababababababababababababababababab\\" (read-keyset \\"receiver-guard\\") 2.000001)","data":{"receiver-guard":{"keys":["abababababababababababababababababababababababababababababababab"],"pred":"keys-all"}}}},"signers":[{"pubKey":"01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","scheme":"ED25519","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","k:abababababababababababababababababababababababababababababababab",{"decimal":"1.0"}]},{"name":"n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.TRANSFER","args":["k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","k:abababababababababababababababababababababababababababababababab",{"decimal":"2.000001"}]}]}],"meta":{"chainId":"2","sender":"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","gasLimit":2500,"gasPrice":1e-7,"ttl":28800,"creationTime":1796324201},"nonce":"rosen:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:0"}',
  hash: 'vmqpAW6FXADJ4nDZtKvMJppHKJhgG2YKaa7ARdG3SsI',
};

// a lock transaction simulated by a Kadena mainnet node: 125.5 KDA to
// `lockSampleAddress` with rosen data for Ergo
export const lockSampleAddress =
  'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf';
export const lockSampleTx = {
  hash: '9k9eUxD7QftqAxBoi8-xa3A-OiJ0DziPGVsLIzB76Gs',
  cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 125.5)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"125.5"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151362},"nonce":"rosen-sample-kda-lock"}',
  sigs: [
    {
      sig: '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
    },
  ],
  status: 'success',
  gas: 260,
  txId: 19957327,
  events: [
    {
      name: 'TRANSFER',
      module: {
        namespace: null,
        name: 'coin',
      },
      moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
      params: [
        'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
        'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf',
        {
          decimal: '125.5',
        },
      ],
    },
    {
      name: 'TRANSFER',
      module: {
        namespace: null,
        name: 'coin',
      },
      moduleHash: 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s',
      params: [
        'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
        'NoMiner',
        {
          decimal: '0.000026',
        },
      ],
    },
  ],
};
export const lockSampleBlock = {
  hash: 'ifcAXdeRSJECYuRVc91HwBYrrnzjK5Mg5LJyJrWvPEc',
  parentHash: '_fYn6ySHFg9mgxg1ekZryiy69xfg6trmfJB_cWlwEYk',
  height: 7453499,
};
