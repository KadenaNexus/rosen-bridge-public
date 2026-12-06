# Wallet signing test page

One HTML file that runs the lock builder and the wallet-answer checker of `upstream/ui/networks/kadena` against a real wallet (eckoWALLET in a desktop browser, or the wallet object inside the Linx app) on mainnet, chain 2.

- Steps 1 to 4 send nothing: connect, build the lock, sign in the wallet, trial run on the node.
- Step 5 sends the lock for real after a confirmation. The receiver is the test bridge wallet of the 4 Dec 2026 demonstration, so the amount can be refunded with `rosen_mainnet_demo.zip refund`.
- The page shows a report (browser, the wallet's raw answers, results) to copy back. It holds no private key.

Build: `python3 build.py` (needs `node_modules` in `upstream/ui` and `upstream/guard-service`). The built file is not committed.

Serve it over http (wallet extensions do not act on files opened from disk), for example `python3 -m http.server 8080` in the folder of the file.
