// Response bodies of POST /chain/2/pact/api/v1/local of a Kadena mainnet
// node, as text.

// balance of KDA: 69035.583992430000 (given as text by the node)
export const kdaBalanceResponse =
  '{"gas":16,"result":{"status":"success","data":{"balance":{"decimal":"69035.583992430000"},"precision":{"int":12}}},"reqKey":"cB4TQQsUA9l78cMSVmLbJUXuWIBt3TcpD7k6HKUn2Y4","logs":"DldRwCblQ7Loqy6wYJnaodHl30d3j3eH-qtFzfEv46g","metaData":{"blockHeight":7459354,"blockTime":1796324788133000,"prevBlockHash":"qqm7Hgdd8YJBwC3XN3kpDq4ruf0YwcD3Yw_HRJhOjOI","publicMeta":{"chainId":"2","creationTime":1796324731,"gasLimit":100000,"gasPrice":1.0e-8,"sender":"","ttl":600}},"continuation":null,"txId":19993017}';
export const kdaMissingAccountResponse =
  '{"gas":100000,"result":{"status":"failure","error":{"callStack":[],"type":"TxFailure","message":"No value found in table coin_coin-table for key: k:abababab...","info":"coin.get-balance.{klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s}:0"}},"reqKey":"GIi5cCy5UmrXj0vQat-TZKjGvBEFi9B-Oz-E7xtVws0","logs":null,"metaData":null,"continuation":null,"txId":null}';
// balance of kb-USDC: 265.581961 (given as number by the node)
export const tokenBalanceResponse =
  '{"gas":25,"result":{"status":"success","data":{"balance":265.581961,"precision":{"int":6}}},"reqKey":"r06dqvPsubjMhrCVGTk-SyHuodnSvPDUEv5Bc3X1KAo","logs":"DldRwCblQ7Loqy6wYJnaodHl30d3j3eH-qtFzfEv46g","metaData":{"blockHeight":7459354,"blockTime":1796324788133000,"prevBlockHash":"qqm7Hgdd8YJBwC3XN3kpDq4ruf0YwcD3Yw_HRJhOjOI","publicMeta":{"chainId":"2","creationTime":1796324732,"gasLimit":100000,"gasPrice":1.0e-8,"sender":"","ttl":600}},"continuation":null,"txId":19993017}';
export const unknownModuleResponse =
  '{"gas":100000,"result":{"status":"failure","error":{"callStack":[],"type":"EvalError","message":"Module free.nope has no such member: get-balance","info":"<toplevel>:0"}},"reqKey":"czT0F4zqq55s5BnCZ7rjwzB2A-KU5Lu5aDSks3xxG6c","logs":null,"metaData":null,"continuation":null,"txId":null}';
