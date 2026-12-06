import { LinxWallet } from '@rosen-ui/linx-wallet';

import { kadena } from '@/networks';
import { getTokenMap } from '@/tokenMap/getClientTokenMap';

export const linxWallet = new LinxWallet({
  networks: [kadena],
  getTokenMap,
});
