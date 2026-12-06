import { EckoWallet } from '@rosen-ui/ecko-wallet';

import { ICON } from './icon';

/**
 * Linx is a phone wallet. A site opened inside the browser of the Linx app
 * gets the same wallet object as eckoWALLET adds in a desktop browser, so
 * this wallet is the eckoWALLET one under its own name, available only
 * inside Linx.
 */
export class LinxWallet extends EckoWallet {
  icon = ICON;

  name = 'Linx';

  label = 'Linx';

  link = 'https://x.com/linx_labs';

  isAvailable = (): boolean => {
    return this.hasProvider() && this.isLinxBrowser();
  };
}
