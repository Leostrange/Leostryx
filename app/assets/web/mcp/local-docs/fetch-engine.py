"""Operator step. This file is never loaded by MCP. Refuse unreviewed upstream updates."""
import argparse,hashlib,json,os,pathlib,tempfile,urllib.request
parser=argparse.ArgumentParser()
src=parser.add_mutually_exclusive_group(required=True)
src.add_argument('--download',action='store_true')
src.add_argument('--from-dir',type=pathlib.Path)
parser.add_argument('--dest',type=pathlib.Path,default=None)
args=parser.parse_args()
root=pathlib.Path(__file__).resolve().parent
dest=args.dest.resolve() if args.dest else (root/'engine')
if dest.is_symlink(): raise SystemExit('Unexpected engine path')
pins=json.loads((root/'engine.lock.json').read_text())
assets={}
for remote,local,digest in [('anymd_wasm.js','anymd_wasm.mjs',pins['js']),('anymd_wasm_bg.wasm','anymd_wasm_bg.wasm',pins['wasm'])]:
    if args.download:
        req=urllib.request.Request('https://anymd.sylphx.com/wasm/'+remote,headers={'User-Agent':'Leostryx-AnyMD/1.0'})
        stream=urllib.request.urlopen(req,timeout=90)
    else:
        stream=(args.from_dir/local).open('rb')
    with stream as f: raw=f.read(16777217)
    if len(raw)>16777216 or hashlib.sha256(raw).hexdigest()!=digest:
        raise SystemExit('Asset changed. Review the upstream release before changing the lock.')
    assets[local]=raw
dest.mkdir(mode=0o700,parents=True,exist_ok=True)
os.chmod(dest,0o700)
for name,data in assets.items():
    with tempfile.NamedTemporaryFile(dir=dest,delete=False) as f:
        f.write(data)
        tmp=f.name
    os.chmod(tmp,0o600)
    os.replace(tmp,dest/name)
    print(name,len(data),'SHA-256 OK')
