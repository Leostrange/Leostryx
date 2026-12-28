// Only approved bytes, never a source path.
import {load} from './engine.mjs';
import {parentPort,workerData} from 'node:worker_threads';
const [ext,unitArg,posArg,mode]=process.argv.slice(2);
const unit=Number(unitArg),pos=Number(posArg);
const chunks=[];
let n=0;
for await(const chunk of (parentPort?[workerData]:process.stdin)){
  n+=chunk.length;if(n>2097152)throw Error();
  chunks.push(chunk);
}
if(!n||!/^\.(pdf|md|txt|csv|tsv|html|docx|xlsx|pptx)$/.test(ext))throw Error();
const anymd=await load();
const result=JSON.parse(anymd.convertDetailed(Buffer.concat(chunks),'source'+ext));
const units=result.source_units;
if(!Array.isArray(units)||units.length===0||units.length>500||!Number.isSafeInteger(unit)||unit<0||unit>=units.length)throw Error();
const info=(u,i)=>{
  const label=typeof u.label==='string'?u.label.slice(0,200):null;
  const m=result.format==='pdf'&&/^page\s+([1-9]\d*)$/i.exec(label||'');
  const page=m&&Number.isSafeInteger(Number(m[1]))?Number(m[1]):null;
  return {unit:i,page,label,unit_status:u.status??null};
};
const data={format:result.format,units:units.length,failed_pages:result.failed_pages??[]};
if(mode==='pages'){
  if(result.format!=='pdf')throw Error();
  data.labels=units.map((u,i)=>({unit:i,page:info(u,i).page}));
}else if(mode==='outline'){
  const end=Math.min(units.length,unit+24);
  data.locations=units.slice(unit,end).map((u,i)=>({...info(u,unit+i),
    preview:String(u.text??'').replace(/\s+/g,' ').trim().slice(0,120)}));
  data.next=end<units.length?{unit:end}:null;
}else if(mode==='read'){
  const u=units[unit],text=String(u.text??'');
  if(!Number.isSafeInteger(pos)||pos<0||pos>text.length||(pos>0&&/[\uDC00-\uDFFF]/.test(text[pos])))throw Error();
  let end=Math.min(text.length,pos+10000);
  if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))--end;
  Object.assign(data,info(u,unit),{char:pos,markdown:text.slice(pos,end),
    next:end<text.length?{unit,char:end}:unit+1<units.length?{unit:unit+1,char:0}:null});
}else throw Error();
const message=JSON.stringify(data);
if(Buffer.byteLength(message)>131072)throw Error();
if(parentPort)parentPort.postMessage(message);
else process.stdout.write(message);
