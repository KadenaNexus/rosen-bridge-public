import json,subprocess,hashlib,base64,time
hosts=['api.chainweb-community.org','chainweb.ecko.finance','chainweb.eckowallet.com','node.kadena.ws','kadena.dapp.runonflux.io']
OBJ=['-H','Accept: application/json;blockheader-encoding=object']
def curl(*a):
    t=time.time()
    p=subprocess.run(['curl','-sS','-m','25','-o','/tmp/p.out','-w','%{http_code}',*a],capture_output=True,text=True)
    try: body=open('/tmp/p.out').read()
    except Exception: body=''
    return p.stdout, body, round(time.time()-t,2)
for h in hosts:
    B=f'https://{h}/chainweb/0.0/mainnet01'
    res={}
    c,b,t=curl(B+'/cut'); cut=json.loads(b)['hashes']['2']; res['cut']=f'{c} {t}s h={cut["height"]}'
    c,b,t=curl(*OBJ,B+f'/chain/2/header/{cut["hash"]}'); res['header']=c
    try: hdr=json.loads(b)
    except Exception: hdr=None
    c,b,t=curl('-X','POST','-H','Content-Type: application/json',*OBJ,'-d',json.dumps({'lower':[],'upper':[cut['hash']]}),B+f'/chain/2/header/branch?minheight={cut["height"]-2}&maxheight={cut["height"]}'); res['header/branch']=c
    c,b,t=curl('-X','POST','-H','Content-Type: application/json',*OBJ,'-d',json.dumps({'lower':[],'upper':[cut['hash']]}),B+f'/chain/2/block/branch?minheight={cut["height"]-2}&maxheight={cut["height"]}'); res['block/branch']=c
    if hdr:
        c,b,t=curl(B+f'/chain/2/payload/{hdr["payloadHash"]}/outputs?height={hdr["height"]}'); res['payload/outputs']=c
    cmd=json.dumps({'networkId':'mainnet01','payload':{'exec':{'code':'(coin.get-balance "k:a719ef6a5834728992b53b1d99af590c2f78e0ed15a4c40288c137987fbdcf18")','data':{}}},'signers':[],'meta':{'chainId':'2','sender':'','gasLimit':100000,'gasPrice':1e-8,'ttl':600,'creationTime':int(time.time())-90},'nonce':'q'},separators=(',',':'))
    hh=base64.urlsafe_b64encode(hashlib.blake2b(cmd.encode(),digest_size=32).digest()).decode().rstrip('=')
    c,b,t=curl('-X','POST','-H','Content-Type: application/json','--data-binary',json.dumps({'cmd':cmd,'hash':hh,'sigs':[]}),B+'/chain/2/pact/api/v1/local?preflight=false&signatureVerification=false'); res['local']=c+(' ok' if '0.1' in b else ' '+b[:40])
    c,b,t=curl('-X','POST','-H','Content-Type: application/json','-d',json.dumps({'requestKeys':['TPgHCs_FVcAvpPFVwvRTQg1Ucb5nMJqVzLFPYRjB7aA']}),B+'/chain/2/pact/api/v1/poll'); res['poll']=c+(' found' if 'blockHeight' in b else ' not found')
    c,b,t=curl(f'https://{h}/info'); 
    try: info=json.loads(b); res['version']=info.get('nodePackageVersion') or info.get('nodeVersion')
    except Exception: res['info']=c
    ip=subprocess.run(['getent','hosts',h],capture_output=True,text=True).stdout.split()
    print(h, json.dumps(res), ip[:1])
