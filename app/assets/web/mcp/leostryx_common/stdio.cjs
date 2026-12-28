'use strict';
// Accepted local wire format: one UTF-8 JSON-RPC message per line, one long-running tool at a time.
const {TextDecoder}=require('node:util');
const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const record=o=>o!==null && typeof o==='object' && !Array.isArray(o);
class InputError extends Error {}
function fail(message='Invalid arguments'){throw new InputError(message);}
function fields(o,allowed){
  if(!record(o)||Object.keys(o).some(k=>!allowed.includes(k)))fail();
}
function tool(name,description,readOnly,properties,required,run,openWorld=false){
  return {schema:{name,description,
    annotations:{readOnlyHint:readOnly,destructiveHint:!readOnly,openWorldHint:openWorld},
    inputSchema:{type:'object',additionalProperties:false,properties,required}},run};
}
function serve(name,definitions,{close=()=>{},frameLimit=65536}={}){
  const emit=obj=>{
    if(!process.stdout.write(JSON.stringify(obj)+'\n'))process.stdin.pause();
  };
  process.stdout.on('drain',()=>process.stdin.resume());
  const err=(id,code,message)=>emit({jsonrpc:'2.0',id,error:{code,message}});
  let ready=false,active=null,ended=false,closed=false;
  function cleanup(){
    if(!closed&&ended&&!active){closed=true;close();}
  }
  function request(frame){
    let msg;
    try{msg=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(frame));}
    catch{return err(null,-32700,'Invalid JSON');}
    if(!record(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')
      return err(null,-32600,'Invalid request');
    if(!Object.hasOwn(msg,'id')){
      if(msg.method==='notifications/cancelled'&&active&&active.id===msg.params?.requestId)
        active.controller.abort();
      return;
    }
    const {id,method,params={}}=msg;
    if(!(typeof id==='string'&&id.length<=256)&&!Number.isSafeInteger(id))
      return err(null,-32600,'Invalid id');
    const ok=result=>emit({jsonrpc:'2.0',id,result});
    if(!record(params))return err(id,-32602,'Invalid params');
    if(method==='ping')return ok({});
    if(method==='initialize'){
      ready=true;
      return ok({protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],
        serverInfo:{name,version:'1.0.0'},capabilities:{tools:{}}});
    }
    if(!ready)return err(id,-32600,'Initialize first');
    if(method==='tools/list')return ok({tools:definitions.map(d=>d.schema)});
    if(method!=='tools/call')return err(id,-32601,'Unknown method');
    const d=definitions.find(x=>x.schema.name===params.name);
    if(!d)return err(id,-32602,'Unknown or disabled tool');
    const args=params.arguments===undefined?{}:params.arguments;
    if(!record(args))return err(id,-32602,'Object arguments required');
    const bad=e=>ok({isError:true,content:[{type:'text',text:e instanceof InputError?e.message:'Local operation failed'}]});
    if(active)return bad(new InputError('Busy. Retry after the preceding call.'));
    const controller=new AbortController();
    const finish=result=>ok({content:[{type:'text',text:JSON.stringify(result)}]});
    try{
      const result=d.run(args,controller.signal);
      if(result&&typeof result.then==='function'){
        active={id,controller};
        result.then(finish,bad).finally(()=>{active=null;cleanup();});
      }else finish(result);
    }catch(e){bad(e);}
  }
  const frame=Buffer.alloc(frameLimit);
  let used=0,overflow=false;
  process.stdin.on('data',chunk=>{
    let p=0;
    while(p<chunk.length){
      const end=chunk.indexOf(10,p),until=end<0?chunk.length:end;
      if(!overflow){
        if(used+until-p>frameLimit)overflow=true;
        else used+=chunk.copy(frame,used,p,until);
      }
      if(end<0)break;
      if(overflow)err(null,-32600,'Frame exceeds limit');
      else if(used)request(frame.subarray(0,used));
      overflow=false;used=0;p=end+1;
    }
  });
  process.stdin.on('end',()=>{ended=true;cleanup();});
  for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>{
    ended=true;active?.controller.abort();process.stdin.destroy();cleanup();
  });
  process.stdout.on('error',()=>{active?.controller.abort();process.exit(1);});
}
module.exports={tool,serve,fields,fail,InputError};
