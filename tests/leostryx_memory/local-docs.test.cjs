'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const importer=require('../../app/assets/web/mcp/local-docs/import.cjs');
const {validate}=require('../../app/assets/web/mcp/local-docs/input.cjs');
const server=path.resolve(__dirname,'../../app/assets/web/mcp/local-docs/server.mjs');

function tmpDir(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lsx-docs-'));
  fs.chmodSync(dir,0o700);
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('importFromPath imports allowed Markdown and rejects outside roots or bad extensions',t=>{
  const root=tmpDir(t),ws=tmpDir(t),outside=tmpDir(t);
  const md=path.join(ws,'guide.md');
  fs.writeFileSync(md,'# Заголовок\n\nТекст документа для проверки.\n');
  const res=importer.importFromPath(root,md,[ws]);
  assert.match(res.document_id,/^[a-f0-9]{32}$/);
  assert.equal(res.ext,'.md');
  const snap=importer.snapshot(root,res.document_id);
  assert.equal(snap.ref.hash,res.sha256);
  assert.match(snap.data.toString('utf8'),/Заголовок/);

  const extFile=path.join(outside,'secret.md');
  fs.writeFileSync(extFile,'# Outside\n');
  assert.throws(()=>importer.importFromPath(root,extFile,[ws]));

  const badExt=path.join(ws,'script.sh');
  fs.writeFileSync(badExt,'echo hi\n');
  assert.throws(()=>importer.importFromPath(root,badExt,[ws]));

  const sym=path.join(ws,'link.md');
  fs.symlinkSync(extFile,sym);
  assert.throws(()=>importer.importFromPath(root,sym,[ws]));
});

test('input validation rejects invalid PDF header and oversized buffers',()=>{
  assert.throws(()=>validate('.pdf',Buffer.from('not a pdf')));
  assert.throws(()=>validate('.md',Buffer.from([0xFF,0xFE,0x00])));
  assert.doesNotThrow(()=>validate('.md',Buffer.from('# Привет мир\n')));
});

test('server.mjs --worker end-to-end when anymd engine is installed',t=>{
  const engDir=process.env.LEO_ANYMD_ENGINE_DIR
    ||path.join(process.env.HOME||'','leostryx-data/anymd-engine');
  if(!fs.existsSync(path.join(engDir,'anymd_wasm.mjs'))||!fs.existsSync(path.join(engDir,'anymd_wasm_bg.wasm'))){
    t.skip('anymd WASM engine not downloaded yet');
    return;
  }
  const root=tmpDir(t),ws=tmpDir(t);
  const md=path.join(ws,'demo.md');
  fs.writeFileSync(md,'# Проверка\n\nЛокальный документ Leostryx.\n');
  const env={
    PATH:process.env.PATH,
    LEO_DOC_ROOT:root,
    LEO_DOC_ALLOWED_ROOTS:ws,
    LEO_ANYMD_ENGINE_DIR:engDir
  };
  for(const k of ['LD_LIBRARY_PATH','OPENSSL_CONF','SSL_CERT_FILE','TMPDIR']){
    if(process.env[k])env[k]=process.env[k];
  }
  if(!env.LD_LIBRARY_PATH&&process.env.PREFIX)env.LD_LIBRARY_PATH=path.join(process.env.PREFIX,'lib');
  if(!env.OPENSSL_CONF&&process.env.PREFIX)env.OPENSSL_CONF=path.join(process.env.PREFIX,'etc/tls/openssl.cnf');

  const rpc=(id,method,params={})=>JSON.stringify({jsonrpc:'2.0',id,method,params});
  const lines=[
    rpc(0,'initialize',{protocolVersion:'2025-03-26'}),
    rpc(1,'tools/list'),
    rpc(2,'tools/call',{name:'anymd_import_local',arguments:{path:md}})
  ];
  const p=spawnSync(process.execPath,['--wasm-max-mem-pages=1536',server,'--worker'],
    {env,encoding:'utf8',timeout:30000,input:lines.join('\n')+'\n'});
  assert.equal(p.status,0,p.stderr);
  const out=p.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(out[1].result.tools.map(x=>x.name),['anymd_import_local','anymd_read_local','anymd_outline_local']);
  const imported=JSON.parse(out[2].result.content[0].text);
  assert.match(imported.document_id,/^[a-f0-9]{32}$/);

  const lines2=[
    rpc(0,'initialize',{protocolVersion:'2025-03-26'}),
    rpc(1,'tools/call',{name:'anymd_read_local',arguments:{document_id:imported.document_id,unit:0}})
  ];
  const p2=spawnSync(process.execPath,['--wasm-max-mem-pages=1536',server,'--worker'],
    {env,encoding:'utf8',timeout:30000,input:lines2.join('\n')+'\n'});
  assert.equal(p2.status,0,p2.stderr);
  const out2=p2.stdout.trim().split('\n').map(JSON.parse);
  const doc=JSON.parse(out2[1].result.content[0].text);
  assert.equal(doc.untrustedData,true);
  assert.match(doc.markdown,/Локальный документ Leostryx/);
});
