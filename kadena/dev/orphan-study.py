import json,subprocess,sys,time,collections
N='https://api.chainweb-community.org/chainweb/0.0/mainnet01/chain/2'
H=['-H','Accept: application/json;blockheader-encoding=object']
def curl(*a):
    for i in range(4):
        out=subprocess.run(['curl','-sS','-m','90',*a],capture_output=True,text=True).stdout
        try: return json.loads(out)
        except Exception: time.sleep(2)
    raise SystemExit('failed '+out[:200])
cut=json.loads(subprocess.run(['curl','-sS','-m','60',N.rsplit('/chain',1)[0]+'/cut'],capture_output=True,text=True).stdout)['hashes']['2']
top=cut['height']-10; SPAN=int(sys.argv[1]); lo=top-SPAN+1
allh={}; nxt=None
while True:
    url=f'{N}/header?minheight={lo}&maxheight={top}&limit=1000'+(f'&next={nxt}' if nxt else '')
    r=curl(*H,url)
    for h in r['items']: allh[h['hash']]=h
    nxt=r.get('next')
    if not nxt or not r['items']: break
canon=set(); nxt=None
while True:
    url=f'{N}/header/branch?minheight={lo}&maxheight={top}&limit=1000'+(f'&next={nxt}' if nxt else '')
    r=curl('-X','POST','-H','Content-Type: application/json',*H,'-d',json.dumps({'lower':[],'upper':[cut['hash']]}),url)
    for h in r['items']: canon.add(h['hash'])
    nxt=r.get('next')
    if not nxt or not r['items']: break
orph=[h for k,h in allh.items() if k not in canon]
byhash={h['hash']:h for h in orph}
def depth(h):
    d=1
    while h['parent'] in byhash: h=byhash[h['parent']]; d+=1
    return d
# longest orphan chains: only count tips (orphans that are nobody's parent)
parents={h['parent'] for h in orph}
tips=[h for h in orph if h['hash'] not in parents]
dist=collections.Counter(depth(h) for h in tips)
times=sorted(h['creationTime'] for k,h in allh.items() if k in canon)
print(json.dumps({'from':lo,'to':top,'heights':SPAN,'headers_seen':len(allh),'canonical':len(canon),'orphans':len(orph),'orphan_branches_by_length':dict(sorted(dist.items())),'days':round((times[-1]-times[0])/86400e6,2),'mean_block_s':round((times[-1]-times[0])/1e6/(len(times)-1),2),'orphan_heights':sorted(h['height'] for h in orph)[:60]}))
