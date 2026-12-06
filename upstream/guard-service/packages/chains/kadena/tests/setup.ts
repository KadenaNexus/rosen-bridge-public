import { DummyLogger } from '@rosen-bridge/abstract-logger';
import { chainValidators, chainDecoders } from '@rosen-bridge/address-codec';
import { AddressManager } from '@rosen-bridge/address-manager';

// rosen-extractor validates the target address of a lock transaction
AddressManager.init(chainValidators, chainDecoders, new DummyLogger());
