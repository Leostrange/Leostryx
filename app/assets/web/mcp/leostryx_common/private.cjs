'use strict';
// Roots are chosen by the operator. They cannot isolate arbitrary programs with this UID.
const fs=require('node:fs'),path=require('node:path');
const {fail}=require('./stdio.cjs');
const projectOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(s);
const hasOwner=s=>typeof process.getuid!=='function'||s.uid===process.getuid();
function privateDir(root,create=false){
  if(typeof root!=='string'||!path.isAbsolute(root)||root.includes('\0'))fail('Private absolute root required');
  const dir=path.resolve(root);
  if(create)fs.mkdirSync(dir,{mode:0o700,recursive:true});
  const st=fs.lstatSync(dir);
  if(!st.isDirectory()||!hasOwner(st)||(st.mode&0o077))fail('Private directory required');
  // Android may alias /data/data to /data/user/0. Pin its resolved parent.
  return fs.realpathSync(dir);
}
function checkFile(st,limit=Infinity,privateOnly=true,checkOwner=true){
  if(!st.isFile()||(checkOwner&&!hasOwner(st))||st.nlink!==1||st.size>limit||(privateOnly&&(st.mode&0o077)))
    fail('Unexpected file type, permissions or size');
}
function boundedFile(file,limit,privateOnly=true,checkOwner=true){
  const c=fs.constants;
  const fd=fs.openSync(file,c.O_RDONLY|c.O_NOFOLLOW|c.O_NONBLOCK);
  try{
    const st=fs.fstatSync(fd);
    checkFile(st,limit,privateOnly,checkOwner);
    const buf=Buffer.alloc(st.size+1);
    let n=0;
    while(n<buf.length){
      const got=fs.readSync(fd,buf,n,buf.length-n,null);
      if(!got)break;
      n+=got;
    }
    if(n!==st.size)fail('File changed during read');
    return buf.subarray(0,n);
  }finally{fs.closeSync(fd);}
}
module.exports={projectOK,privateDir,checkFile,boundedFile};
