import { EckoWallet } from '@rosen-ui/ecko-wallet';

import { kadena } from '@/networks';
import { getTokenMap } from '@/tokenMap/getClientTokenMap';

export const eckoWallet = new EckoWallet({
  networks: [kadena],
  getTokenMap,
});
