// Transactions simulated by a Kadena mainnet node (chain 2) for existing
// accounts; the results and events are the node's own output.

export const lockAddress =
  'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf';
export const senderAddress =
  'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15';
export const ergoTokenIds = {
  rsKda: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
  rsKbUsdc: '0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0',
};

export const transactions = {
  failed: {
    hash: 'TH9Vf5W-dzymv6KcfmGKYZNSNDNtMftAdo3YdhoRN5g',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 99999999.0)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"99999999.0"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151366},"nonce":"rosen-sample-failed"}',
    sigs: [
      {
        sig: '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      },
    ],
    status: 'failure',
    gas: 2500,
    txId: null,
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
          'NoMiner',
          {
            decimal: '0.00025',
          },
        ],
      },
    ],
  },
  kdaLock16Digits: {
    hash: 'G-m-RUaNcmEdCmfYwb1G3Nlzvp5OlF_vIsvpq-vikyM',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 6000.123456789012)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"6000.123456789012"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151363},"nonce":"rosen-sample-kda-lock-16-digits"}',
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
            decimal: '6000.123456789012',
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
  },
  kdaLockSmallestUnit: {
    hash: 'VfLVrOMF_oUWcHfPjGApjQBhnGw8ZJ0CUx3Qye5qmbg',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 0.000000000001)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"0.000000000001"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151363},"nonce":"rosen-sample-kda-lock-smallest-unit"}',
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
            decimal: '0.000000000001',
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
  },
  kdaLock: {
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
  },
  noRosenData: {
    hash: 'f87xsvIBWib1rSYMblfFfWxyo6_ZAtwtJCpp6sfMVbM',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 125.5)","data":{}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"125.5"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151364},"nonce":"rosen-sample-no-rosen-data"}',
    sigs: [
      {
        sig: '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      },
    ],
    status: 'success',
    gas: 258,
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
            decimal: '0.0000258',
          },
        ],
      },
    ],
  },
  otherReceiver: {
    hash: '9XWh0uFPK-_88YqtK41pjhFPz-KB-ckkblzhVRav5So',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6\\" 125.5)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6",{"decimal":"125.5"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151365},"nonce":"rosen-sample-other-receiver"}',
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
          'k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6',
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
  },
  tokenLock: {
    hash: 'WXdVQV6q1_5EpwYmw-3hbDEc55ASfv_rsguBle922AI',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.transfer-create \\"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" (read-keyset \\"ks\\") 1.5)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"},"ks":{"keys":["f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf"],"pred":"keys-all"}}}},"signers":[{"pubKey":"01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","clist":[{"name":"coin.GAS","args":[]},{"name":"n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC.TRANSFER","args":["k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"1.5"}]}]}],"meta":{"chainId":"2","sender":"k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151364},"nonce":"rosen-sample-token-lock"}',
    sigs: [
      {
        sig: '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      },
    ],
    status: 'success',
    gas: 263,
    txId: 19957327,
    events: [
      {
        name: 'TRANSFER',
        module: {
          namespace: 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff',
          name: 'kb-USDC',
        },
        moduleHash: 'flELr0MJ7dQ-tmbJpdzcHaqbnfZ4nRv9r4Z8W13Tj_k',
        params: [
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf',
          {
            decimal: '1.5',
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
          'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
          'NoMiner',
          {
            decimal: '0.0000263',
          },
        ],
      },
    ],
  },
  twoTransfers: {
    hash: 'JHR3fpRBpZS8QXVEiNFsy6yEqFi0WvWF63x1wTz_-Uk',
    cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 1.0)(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 2.0)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"3.0"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151365},"nonce":"rosen-sample-two-transfers"}',
    sigs: [
      {
        sig: '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      },
    ],
    status: 'success',
    gas: 418,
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
            decimal: '1',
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
          'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf',
          {
            decimal: '2',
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
            decimal: '0.0000418',
          },
        ],
      },
    ],
  },
};

// expected results of `get`
// the amount is wrapped to 9 decimals for KDA; TokenMap.wrapAmount rounds up
// when digits are dropped (6000.123456789012 -> 6000.123456790)
export const rosenData = {
  kdaLock: {
    toChain: 'ergo',
    toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
    bridgeFee: '3000000',
    networkFee: '1000000',
    fromAddress:
      'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
    sourceChainTokenId: 'kda',
    amount: '125500000000',
    targetChainTokenId:
      'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    sourceTxId: '9k9eUxD7QftqAxBoi8-xa3A-OiJ0DziPGVsLIzB76Gs',
    rawData:
      '{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}',
  },
  kdaLock16Digits: {
    toChain: 'ergo',
    toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
    bridgeFee: '3000000',
    networkFee: '1000000',
    fromAddress:
      'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
    sourceChainTokenId: 'kda',
    amount: '6000123456790',
    targetChainTokenId:
      'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    sourceTxId: 'G-m-RUaNcmEdCmfYwb1G3Nlzvp5OlF_vIsvpq-vikyM',
    rawData:
      '{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}',
  },
  tokenLock: {
    toChain: 'ergo',
    toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
    bridgeFee: '3000000',
    networkFee: '1000000',
    fromAddress:
      'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725',
    sourceChainTokenId: 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC',
    amount: '1500000',
    targetChainTokenId:
      '0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0',
    sourceTxId: 'WXdVQV6q1_5EpwYmw-3hbDEc55ASfv_rsguBle922AI',
    rawData:
      '{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}',
  },
};

// expected results of `extractData` (amount is in the smallest unit, 12 decimals for KDA)
export const extractedData = {
  kdaLock16Digits: {
    toChain: 'ergo',
    toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
    bridgeFee: '3000000',
    networkFee: '1000000',
    fromAddress:
      'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
    sourceChainTokenId: 'kda',
    amount: '6000123456789012',
    targetChainTokenId:
      'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    sourceTxId: 'G-m-RUaNcmEdCmfYwb1G3Nlzvp5OlF_vIsvpq-vikyM',
    rawData:
      '{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}',
  },
  kdaLockSmallestUnit: {
    toChain: 'ergo',
    toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
    bridgeFee: '3000000',
    networkFee: '1000000',
    fromAddress:
      'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15',
    sourceChainTokenId: 'kda',
    amount: '1',
    targetChainTokenId:
      'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    sourceTxId: 'VfLVrOMF_oUWcHfPjGApjQBhnGw8ZJ0CUx3Qye5qmbg',
    rawData:
      '{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}',
  },
};
