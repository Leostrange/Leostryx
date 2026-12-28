'use strict';
// Operator-only importer. No URI is opened, and the importer is not an MCP tool.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {privateDir,boundedFile}=require('../leostryx_common/private.cjs');
const {fail}=require('../leostryx_common/stdio.cjs');
const {validate,limit}=require('./input.cjs');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function handle(ref){
  return hash(JSON.stringify([ref.salt,ref.hash,ref.ext,ref.origin])).slice(0,32);
}
function localOrigin(raw){
  if(typeof raw!=='string'||raw.length>2048||/[\u0000-\u001f\\]/.test(raw))fail();
  const url=new URL(raw);
  if(!['file:','content:'].includes(url.protocol)||url.username||url.password||
     url.port||url.search||url.hash||(url.protocol==='file:'&&url.host)||
     (url.protocol==='content:'&&!/^[a-z0-9._-]+$/i.test(url.hostname))||url.href.length>2048)fail();
  return url.href;
}
function writeSnapshot(root,ext,data,originHref){
  const ref={salt:crypto.randomBytes(16).toString('hex'),hash:hash(data),ext,origin:localOrigin(originHref)};
  const id=handle(ref),dir=path.join(privateDir(root,true),id);
  fs.mkdirSync(dir,{mode:0o700});
  try{
    fs.writeFileSync(path.join(dir,'bytes'),data,{flag:'wx',mode:0o600});
    fs.writeFileSync(path.join(dir,'source.json'),JSON.stringify(ref),{flag:'wx',mode:0o600});
  }catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e;}
  return {id,ref};
}
function importFile(root,inbox,name,origin){
  const granted=privateDir(inbox);
  if(typeof name!=='string'||name.length>255||/[\u0000-\u001f/\\:]/.test(name)||
      name.startsWith('.')||name!==path.basename(name))fail();
  const file=path.join(granted,name),ext=path.extname(name).toLowerCase();
  const data=boundedFile(file,limit,false);
  validate(ext,data);
  return writeSnapshot(root,ext,data,origin===undefined?pathToFileURL(file).href:origin).id;
}
function importFromPath(root,filePath,allowedRoots){
  if(typeof filePath!=='string'||!path.isAbsolute(filePath)||filePath.length>2048||/[\u0000-\u001f]/.test(filePath))fail();
  if(!Array.isArray(allowedRoots)||!allowedRoots.length)fail();
  const resolved=fs.realpathSync(filePath);
  const okRoot=allowedRoots.some(r=>{
    if(typeof r!=='string'||!path.isAbsolute(r))return false;
    try{
      const base=fs.realpathSync(r);
      return resolved===base||resolved.startsWith(base+(base.endsWith(path.sep)?'':path.sep));
    }catch{return false;}
  });
  if(!okRoot)fail();
  const ext=path.extname(resolved).toLowerCase();
  const data=boundedFile(resolved,limit,false,false);
  validate(ext,data);
  const {id,ref}=writeSnapshot(root,ext,data,pathToFileURL(resolved).href);
  return {document_id:id,sha256:ref.hash,ext:ref.ext,bytes:data.length,source_uri:ref.origin};
}
function snapshot(root,id){
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))fail();
  const dir=privateDir(path.join(privateDir(root),id));
  const ref=JSON.parse(boundedFile(path.join(dir,'source.json'),8192).toString('utf8'));
  if(handle(ref)!==id||!/^[a-f0-9]{32}$/.test(ref.salt)||localOrigin(ref.origin)!==ref.origin)fail();
  const data=boundedFile(path.join(dir,'bytes'),limit);
  if(hash(data)!==ref.hash)fail();
  validate(ref.ext,data);
  return {ref,data};
}
module.exports={importFile,importFromPath,snapshot,limit};
if(require.main===module){
  try{
    process.umask(0o077);
    if(process.argv.length<3||process.argv.length>4)fail();
    console.log(importFile(process.env.LEO_DOC_ROOT,process.env.LEO_DOC_INBOX,process.argv[2],process.argv[3]));
  }catch{
    process.stderr.write('Import declined. Check private inbox, basename, source type, size and local origin.\n');
    process.exitCode=1;
  }
}
