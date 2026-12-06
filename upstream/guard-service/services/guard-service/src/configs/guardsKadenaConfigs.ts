import config from 'config';

import { KADENA_CHAIN, KadenaConfigs } from '@rosen-chains/kadena';

import { getConfigIntKeyOrDefault } from './configs';
import { rosenConfig } from './rosenConfig';

class GuardsKadenaConfigs {
  // service configs
  static chainweb = {
    url: config.get<string>('kadena.chainweb.url'),
    timeout: getConfigIntKeyOrDefault('kadena.chainweb.timeout', 30), // seconds
  };

  // value configs
  static networkId = config.get<string>('kadena.networkId');
  static chainId = config.get<string>('kadena.chainId');
  static gasLimit = BigInt(config.get<string>('kadena.gasLimit'));
  static gasPrice = BigInt(config.get<string>('kadena.gasPrice'));
  static ttl = getConfigIntKeyOrDefault('kadena.ttl', 28800);
  static creationTimeTolerance = getConfigIntKeyOrDefault(
    'kadena.creationTimeTolerance',
    600,
  );
  static expiryMargin = getConfigIntKeyOrDefault('kadena.expiryMargin', 300);

  // confirmation configs
  static observationConfirmation = getConfigIntKeyOrDefault(
    'kadena.confirmation.observation',
    20,
  );
  static paymentConfirmation = getConfigIntKeyOrDefault(
    'kadena.confirmation.payment',
    20,
  );
  static coldTxConfirmation = getConfigIntKeyOrDefault(
    'kadena.confirmation.cold',
    20,
  );
  static manualTxConfirmation = getConfigIntKeyOrDefault(
    'kadena.confirmation.manual',
    20,
  );
  static arbitraryTxConfirmation = getConfigIntKeyOrDefault(
    'kadena.confirmation.arbitrary',
    20,
  );

  // the kadena-related contract, addresses and tokens in rosen bridge
  static kadenaContractConfig = rosenConfig.contractReader(KADENA_CHAIN);

  // tss related configs
  static tssChainCode = config.get<string>('kadena.tssChainCode');

  // KadenaChain required configs
  static chainConfigs: KadenaConfigs = {
    fee: 0n, // fee config is not used in Kadena (gas limit and price are)
    confirmations: {
      observation: this.observationConfirmation,
      payment: this.paymentConfirmation,
      cold: this.coldTxConfirmation,
      manual: this.manualTxConfirmation,
      arbitrary: this.arbitraryTxConfirmation,
    },
    addresses: {
      lock: this.kadenaContractConfig.addresses.lock,
      cold: this.kadenaContractConfig.addresses.cold,
      permit: this.kadenaContractConfig.addresses.WatcherPermit,
      fraud: this.kadenaContractConfig.addresses.Fraud,
    },
    rwtId: this.kadenaContractConfig.tokens.RWTId,
    networkId: this.networkId,
    chainId: this.chainId,
    gasLimit: this.gasLimit,
    gasPrice: this.gasPrice,
    ttl: this.ttl,
    creationTimeTolerance: this.creationTimeTolerance,
    expiryMargin: this.expiryMargin,
  };
}

export default GuardsKadenaConfigs;
