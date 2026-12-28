'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const {MemoryStore}=require('../../app/assets/web/mcp/leostryx_memory/store.cjs');
const {stem}=require('../../app/assets/web/mcp/leostryx_memory/russian.cjs');
const server=path.resolve(__dirname,'../../app/assets/web/mcp/leostryx_memory/server.cjs');
const note={title:'Смета',body:'Утвердили стоимость работ по заявке',source:'demo:one'};
const decision={...note,kind:'decision',reason:'Согласование закупки',decided_on:'2024-02-29',names:['C++','Алёна']};
function folder(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lsx-mem-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function store(t,fn){
  const db=new MemoryStore(folder(t),'lab',true);
  try{fn(db);}finally{db.close();}
}
const rpc=(id,method,params={})=>JSON.stringify({jsonrpc:'2.0',id,method,params});
function wire(root,write,calls,project='lab'){
  const lines=[rpc(0,'initialize',{protocolVersion:'2025-03-26'}),rpc(1,'tools/list'),
    ...calls.map((a,i)=>typeof a==='string'?a:rpc(i+2,'tools/call',{name:a[0],arguments:a[1]}))];
  const env={PATH:process.env.PATH};
  for(const k of ['LD_LIBRARY_PATH','OPENSSL_CONF','SSL_CERT_FILE','TMPDIR']){
    if(process.env[k])env[k]=process.env[k];
  }
  if(!env.LD_LIBRARY_PATH&&process.env.PREFIX)env.LD_LIBRARY_PATH=path.join(process.env.PREFIX,'lib');
  if(!env.OPENSSL_CONF&&process.env.PREFIX)env.OPENSSL_CONF=path.join(process.env.PREFIX,'etc/tls/openssl.cnf');
  const p=spawnSync(process.execPath,[server,'--project',project,'--root',root,...(write?['--enable-writes']:[])],
    {env,encoding:'utf8',timeout:15000,input:lines.join('\n')+'\n'});
  assert.equal(p.status,0,p.stderr);
  const output=p.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(output.length,lines.length);
  assert.equal(output[0].result.protocolVersion,'2025-03-26');
  return output;
}
function result(reply){
  assert(!reply.result.isError);
  const content=JSON.parse(reply.result.content[0].text);
  assert.equal(content.untrustedData,true);
  return content.result;
}
test('Russian Snowball forms and mixed labels',()=>{
  for(const [word,expected] of [['работами','работ'],['машины','машин'],['национальность','национальн'],
    ['красивыми','красив'],['деревья','дерев'],['сделавшись','сдела'],['C++','c++'],['Ёлка','елк']])
    assert.equal(stem(word),expected,word);
});
test('stdio transport, opt-in writes, fields and scope survive a restart',t=>{
  const root=folder(t);
  const w=wire(root,true,[['memory_put',decision],['memory_synonym_add',{left:'цена',right:'стоимость'}]]);
  assert.equal(w[1].result.tools.length,4);
  assert.equal(result(w[2]).id,1);assert.equal(result(w[3]).ok,true);
  const q=wire(root,false,[['memory_search',{query:'цены'}],['memory_get',{id:1}],['memory_put',note],
     ['memory_search',{query:'работа',project:'other'}]]);
  assert.deepEqual(q[1].result.tools.map(x=>x.name),['memory_search','memory_get']);
  assert.equal(result(q[2])[0].id,1);assert.equal(result(q[3]).reason,decision.reason);
  assert.equal(result(q[3]).source,decision.source);
  assert.equal(q[4].error.code,-32602);assert(q[5].result.isError);
  assert.deepEqual(result(wire(root,true,[['memory_search',{query:'смета'}]],'other')[2]),[]);
  assert.equal(fs.statSync(path.join(root,'lab.sqlite')).mode&0o777,0o600);
});
test('exact labels preserve ё, C++ and punctuation',t=>store(t,db=>{
  db.put(decision);
  const find=query=>db.search({query,mode:'exact_name'}).map(r=>r.id);
  assert.deepEqual(find('Алёна'),[1]);assert.deepEqual(find('АЛЁНА'),[1]);
  assert.deepEqual(find('Алена'),[]);assert.deepEqual(find('c++'),[1]);assert.deepEqual(find('C#'),[]);
  assert.deepEqual(db.search({query:'Алена'}).map(r=>r.id),[1]);
}));
test('history is opt in for search, both normal and exact, but addressable by ID',t=>store(t,db=>{
  const id=db.put(decision).id;
  for(const status of ['proposed','rejected'])db.put({...decision,status});
  const next=db.put({...decision,title:'Пересмотр',decided_on:'2024-03-01',supersedes:id}).id;
  for(const a of [{query:'смета'},{query:'Алёна',mode:'exact_name'}]){
    assert.deepEqual(db.search(a).map(r=>r.id),a.mode?[next]:[]);
    const all=db.search({...a,include_history:true});
    assert.deepEqual(all.map(x=>x.status).sort(),[...(a.mode?['active']:[]),'proposed','rejected','superseded']);
  }
  assert.equal(db.get({id}).superseded_by,next);
  assert.equal(db.get({id:next}).supersedes,id);
  assert.equal(db.get({id}).status,'superseded');
  assert.throws(()=>db.put({...decision,supersedes:id}));
}));
test('failed replacement is atomic, dates are real and chronological',t=>store(t,db=>{
  const id=db.put(decision).id;
  for(const change of [{reason:''},{decided_on:'2025-02-29'},{decided_on:'2024-02-28'},
      {status:'proposed'},{status:'rejected'},{status:'superseded'},{supersedes:999}]){
    assert.throws(()=>db.put({...decision,supersedes:id,...change}));
  }
  db.db.exec("CREATE TRIGGER reject_insert BEFORE INSERT ON records BEGIN SELECT RAISE(ABORT,'fixture'); END");
  assert.throws(()=>db.put({...decision,supersedes:id}),/fixture/);
  assert.equal(db.get({id}).status,'active');assert.equal(db.get({id}).superseded_by,null);
  assert.throws(()=>db.put({...note,reason:'not a decision'}));
}));
test('alias bounds, one hop only, no dynamic query syntax',t=>store(t,db=>{
  db.put(note);db.alias({left:'цена',right:'стоимость'});db.alias({left:'тариф',right:'цена'});
  assert.equal(db.search({query:'цена'}).length,1);
  assert.equal(db.search({query:'тариф'}).length,0);
  for(let i=0;i<8;i++)db.alias({left:'термин',right:'слово'+i});
  assert.throws(()=>db.alias({left:'термин',right:'новое'}));
  assert.throws(()=>db.alias({left:'два слова',right:'три'}));
  assert.equal(db.search({query:'"смета" OR *'}).length,0);
  for(const a of [{query:'z',limit:16},{query:'z',include_history:1},{query:'z',mode:'sql'},
       {query:'x'.repeat(257)},{query:'*'},{query:Array.from({length:17},(_,i)=>'a'+i).join(' ')}])
    assert.throws(()=>db.search(a));
  assert.throws(()=>db.put({...note,body:'я'.repeat(8193)}));
}));
test('known credential patterns rejected with no value in MCP output',t=>{
  const v=randomUUID(),root=folder(t);
  const batch=['Bearer '+v,'password='+v,'токен: '+v,'https://u:'+v+'@example.invalid'];
  const out=wire(root,true,batch.map(body=>['memory_put',{...note,body}]));
  assert(out.slice(2).every(x=>x.result.isError));
  assert(!JSON.stringify(out).includes(v));
  assert.deepEqual(result(wire(root,false,[['memory_search',{query:'смета'}]])[2]),[]);
});
test('no symlinks, cross-project hard links, public modes, unknown schema or implicit creation',t=>{
  const root=folder(t),file=path.join(root,'lab.sqlite');
  assert.throws(()=>new MemoryStore(root,'lab'));assert(!fs.existsSync(file));
  for(const id of ['..','../p','/root','x/y','bad name','X','a'.repeat(65)])assert.throws(()=>new MemoryStore(root,id,true));
  new MemoryStore(root,'lab',true).close();
  const link=path.join(root,'mirror.sqlite');
  fs.symlinkSync(file,link);assert.throws(()=>new MemoryStore(root,'mirror'));fs.unlinkSync(link);
  let hardlinked=false;
  try{fs.linkSync(file,link);hardlinked=true;}catch(e){if(e.code!=='EACCES'&&e.code!=='EPERM')throw e;}
  if(hardlinked){assert.throws(()=>new MemoryStore(root,'lab'));fs.unlinkSync(link);}
  fs.chmodSync(file,0o644);assert.throws(()=>new MemoryStore(root,'lab'));fs.chmodSync(file,0o600);
  fs.chmodSync(root,0o755);assert.throws(()=>new MemoryStore(root,'lab'));fs.chmodSync(root,0o700);
  const raw=new DatabaseSync(file);raw.exec('PRAGMA user_version=7');raw.close();
  assert.throws(()=>new MemoryStore(root,'lab',true),/Unsupported memory schema/);
});
test('invalid input and oversized frames recover at newline',t=>{
  const output=wire(folder(t),true,['x'.repeat(65537),'{"bad":',rpc(4,'ping'),['memory_put',note]]);
  assert.equal(output[2].error.code,-32600);assert.equal(output[3].error.code,-32700);
  assert.deepEqual(output[4].result,{});assert.equal(result(output[5]).id,1);
});
