'use strict';
// Optional reader for operator-provided PageIndex-style JSON trees.
// No model, PageIndex SDK, credentials, URL fetch or automatic indexing.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {TextDecoder}=require('node:util');
const {privateDir,boundedFile}=require('../leostryx_common/private.cjs');
const {fields,fail}=require('../leostryx_common/stdio.cjs');
const {snapshot}=require('./import.cjs');
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const validID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const titleOK=t=>typeof t==='string'&&t.length<=200&&t.trim()&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(t);
const parse=data=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
function flatten(tree){
  const rows=[],used=new Set();
  function walk(nodes,depth,parent){
    if(!Array.isArray(nodes)||depth>12)fail();
    for(const item of nodes){
      fields(item,['title','node_id','start_index','end_index','nodes','summary']);
      const {title,node_id:id,start_index:first,end_index:last}=item;
      if(rows.length>=1000||!titleOK(title)||!validID(id)||used.has(id)||
        !Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<1||last<first||last>500)fail();
      used.add(id);
      rows.push({node_id:id,title:title.trim(),start_index:first,end_index:last,parent});
      if(item.nodes!==undefined)walk(item.nodes,depth+1,id);
    }
  }
  if(tree&&Object.hasOwn(tree,'structure')){
    fields(tree,['structure','doc_name','doc_description']);
    tree=tree.structure;
  }
  walk(Array.isArray(tree)?tree:[tree],1,null);
  if(!rows.length)fail();
  return rows;
}
function grant(root,inbox,id,expected,name){
  if(!digest(expected)||typeof name!=='string'||name.length>250||!name.endsWith('.json')||
     name.startsWith('.')||/[\x00-\x1f/\\:]/.test(name)||name!==path.basename(name))fail();
  const {ref}=snapshot(root,id);
  if(ref.ext!=='.pdf'||ref.hash!==expected)fail();
  const raw=boundedFile(path.join(privateDir(inbox),name),524288,false);
  const data=Buffer.from(JSON.stringify({id,sha256:expected,tree_sha256:sha(raw),rows:flatten(parse(raw))}));
  if(data.length>1048576)fail();
  const index=sha(data),file=path.join(privateDir(path.join(privateDir(root),id)),'outline-'+index+'.json');
  try{fs.writeFileSync(file,data,{flag:'wx',mode:0o600});}
  catch(e){if(e.code!=='EEXIST'||!boundedFile(file,1048576).equals(data))throw e;}
  return index;
}
function approved(root,id,hash,index){
  if(!digest(index))fail();
  const file=path.join(privateDir(path.join(privateDir(root),id)),'outline-'+index+'.json');
  const buf=boundedFile(file,1048576);
  if(sha(buf)!==index)fail();
  const saved=parse(buf);
  if(saved.id!==id||saved.sha256!==hash||!digest(saved.tree_sha256)||
     !Array.isArray(saved.rows)||!saved.rows.length||saved.rows.length>1000)fail();
  return saved;
}
function locate(saved,labels,id,offset){
  const pages=new Map();
  for(const {page,unit} of labels){
    if(page===null||pages.has(page))fail();
    pages.set(page,unit);
  }
  if(offset>=saved.rows.length)fail();
  for(const row of saved.rows){
    if(!pages.has(row.start_index)||!pages.has(row.end_index))fail('Page label absent from PDF');
  }
  const results=saved.rows.slice(offset,offset+24).map(row=>({...row,
    first_unit:pages.get(row.start_index),last_unit:pages.get(row.end_index),
    citation:'leostryx-doc:'+id+'#page='+row.start_index}));
  return {tree_sha256:saved.tree_sha256,sections:results,next_offset:offset+results.length<saved.rows.length?offset+results.length:null};
}
module.exports={grant,approved,locate,flatten};
if(require.main===module){
  try{
    process.umask(0o077);
    if(process.argv.length!==5)fail();
    console.log(grant(process.env.LEO_DOC_ROOT,process.env.LEO_DOC_INBOX,...process.argv.slice(2)));
  }catch{process.stderr.write('Tree import declined. Verify the PDF ID, digest and local JSON structure.\n');process.exitCode=1;}
}
