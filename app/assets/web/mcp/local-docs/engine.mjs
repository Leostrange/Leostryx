import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export function resolveEngineDir(){
  const envDir=process.env.LEO_ANYMD_ENGINE_DIR;
  if(typeof envDir==='string'&&path.isAbsolute(envDir)&&!envDir.includes('\0')){
    const resolved=path.resolve(envDir);
    if(existsSync(path.join(resolved,'anymd_wasm.mjs')))return resolved;
  }
  return path.join(fileURLToPath(new URL('.',import.meta.url)),'engine');
}

export function checkEngine(){
  const pins=JSON.parse(readFileSync(new URL('./engine.lock.json',import.meta.url)));
  const dir=resolveEngineDir();
  const read=(name,pin)=>{
    const buf=readFileSync(path.join(dir,name));
    if(createHash('sha256').update(buf).digest('hex')!==pin)throw Error('Unverified engine');
    return buf;
  };
  return {js:read('anymd_wasm.mjs',pins.js),wasm:read('anymd_wasm_bg.wasm',pins.wasm),dir};
}
export async function load(){
  const {js,wasm}=checkEngine();
  const module=new WebAssembly.Module(wasm);
  if(WebAssembly.Module.imports(module).some(i=>i.kind!=='function'||
     !/^(__wbg_getRandomValues_|__wbg___wbindgen_throw_|__wbg_Error_|__wbindgen_init_externref_table)/.test(i.name)))
    throw Error('Unexpected WebAssembly imports');
  // Verified bytes only. Avoid the asynchronous loader's network fallback.
  globalThis.fetch=undefined;
  const anymd=await import('data:text/javascript;base64,'+js.toString('base64'));
  anymd.initSync({module});
  if(anymd.version()!=='8.6.0')throw Error('Unexpected anymd version');
  return anymd;
}
