import { execFileSync } from 'node:child_process';
const N='https://api.chainweb-community.org/chainweb/0.0/mainnet01';
const curl=(args)=>execFileSync('curl',['-sS','-m','40',...args],{maxBuffer:1<<28}).toString();
const get=(p,h=[])=>JSON.parse(curl([...h.flatMap(x=>['-H',x]),N+p]));
const b64=(s)=>JSON.parse(Buffer.from(s,'base64url').toString());
const cut=get('/cut'); const top=cut.hashes['2'];
console.log('chain2 height',top.height);
const want=+process.argv[2]||400;
const hdrs=get(`/chain/2/header?limit=${want}&maxheight=${top.height}&minheight=${top.height-want+1}`,['Accept: application/json;blockheader-encoding=object']);
console.log('headers',hdrs.items.length,'keys',Object.keys(hdrs.items[0]).join(','));
let found=0, txs=0, nonEmpty=0;
for(const h of hdrs.items.reverse()){
  const out=get(`/chain/2/payload/${h.payloadHash}/outputs`);
  if(!globalThis.shown){globalThis.shown=1;console.log('payload keys',Object.keys(out).join(','));}
  if(out.transactions.length) nonEmpty++;
  for(const [t,o] of out.transactions){ txs++;
    const tx=b64(t), res=b64(o); const cmd=JSON.parse(tx.cmd);
    const code=cmd.payload.exec?.code||'(cont)';
    if(/coin\.transfer(-create)? /.test(code) && res.result.status==='success' && found<3){found++;
      console.log('\n--- height',h.height,'creation',h.creationTime,'\nTX',JSON.stringify(tx).slice(0,1500),'\nRES',JSON.stringify(res).slice(0,1800));
      (await import('node:fs')).writeFileSync(`sample-${found}.json`,JSON.stringify({height:h.height,header:h,tx,res},null,1));}
  }
}
console.log('\nblocks',hdrs.items.length,'nonEmpty',nonEmpty,'txs',txs,'transferSamples',found);
const ts=hdrs.items.map(h=>h.creationTime); console.log('avg block time s',(Math.max(...ts)-Math.min(...ts))/1e6/(ts.length-1));
