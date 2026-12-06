import { KadenaNetwork } from '@rosen-network/kadena/dist/client';

import { unwrapFromObject } from '@/safeServerAction';

import { LOCK_ADDRESSES } from '../../../configs';
import * as actions from './server';

export const kadena = new KadenaNetwork({
  lockAddress: LOCK_ADDRESSES.kadena,
  nextHeightInterval: 20,
  ...unwrapFromObject(actions),
});
