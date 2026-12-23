/* Tools complementing InstaBox MCP for Android testing and large file transfer. */
'use strict';
const fs = require('fs'), path = require('path'), https = require('https'), crypto = require('crypto');
const {pipeline} = require('stream');
const MAX = 5 * 1024 * 1024 * 1024;
const idPattern = /^m_[a-zA-Z0-9_-]+$/;
const schemas = [
 ['android_screenshot','Take Android screenshot as an MCP image',{}],
 ['android_ui_tree','Get Android accessibility UI XML',{}],
 ['android_tap','Tap Android screen',{x:{type:'integer',minimum:0},y:{type:'integer',minimum:0}}],
 ['android_swipe','Swipe Android screen',{x1:{type:'integer',minimum:0},y1:{type:'integer',minimum:0},x2:{type:'integer',minimum:0},y2:{type:'integer',minimum:0},duration_ms:{type:'integer',minimum:50,maximum:10000}}],
 ['android_key','Send Android key code',{keycode:{type:'integer',minimum:0,maximum:1000}}],
 ['android_install','Install APK already on the machine',{apk_path:{type:'string',minLength:1}}],
 ['file_upload','Upload a local file to the machine, checking SHA-256',{local_path:{type:'string',minLength:1},remote_path:{type:'string',minLength:1}}],
 ['file_download','Download a machine file to a new local file with SHA-256',{remote_path:{type:'string',minLength:1},local_path:{type:'string',minLength:1}}]
].map(([name,description,props])=>({name:'instabox_'+name,description,inputSchema:{type:'object',properties:{machine_id:{type:'string',pattern:'^m_[a-zA-Z0-9_-]+$'},...props},required:['machine_id',...Object.keys(props)],additionalProperties:false}}));
function validate(a, keys) {
 if (!a || !idPattern.test(a.machine_id || '')) throw Error('A machine_id like m_... is required');
 for (const [k,v] of Object.entries(a)) {
  if (!['machine_id',...keys].includes(k)) throw Error('Unexpected argument: '+k);
  if (k.endsWith('_path') && (typeof v !== 'string' || !path.isAbsolute(v) || v.includes('\0'))) throw Error(k+' must be an absolute path');
  if (['x','y','x1','y1','x2','y2','duration_ms','keycode'].includes(k) && (!Number.isInteger(v)||v<0||v>65535)) throw Error('Invalid '+k);
 }
 for (const k of keys) if (a[k] === undefined) throw Error('Missing '+k);
 if (a.duration_ms !== undefined && (a.duration_ms<50 || a.duration_ms>10000)) throw Error('Invalid duration_ms');
 if (a.keycode !== undefined && a.keycode>1000) throw Error('Invalid keycode');
}
function request(key,method,endpoint,body,options={}) {
 return new Promise((resolve,reject)=>{
  const headers={'X-API-Key':key,'Accept':'application/json'};
  if (Buffer.isBuffer(body)) {headers['Content-Type']='application/json';headers['Content-Length']=body.length;}
  if (options.size!==undefined) {headers['Content-Type']='application/octet-stream';headers['Content-Length']=options.size;}
  const req=https.request('https://api.instabox.sh'+endpoint,{method,headers},res=>{
   if (res.statusCode<200||res.statusCode>=300) {res.resume();return reject(Error('InstaBox HTTP '+res.statusCode));}
   if (options.download) return resolve(res);
   let chunks=[],size=0;res.on('data',c=>{size+=c.length;if(size>2*1024*1024)req.destroy(Error('Response too large'));else chunks.push(c)});
   res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch(_){reject(Error('Invalid InstaBox response'))}});
  });
  req.setTimeout(180000,()=>req.destroy(Error('Request timed out')));req.on('error',reject);
  if(options.stream) pipeline(options.stream,req,e=>{if(e)reject(e)});else req.end(body);
 });
}
function rpcResult(msg, content, error=false){return {jsonrpc:'2.0',id:msg.id,result:{content,isError:error}}}
function resultText(msg,text,error=false){return rpcResult(msg,[{type:'text',text}],error)}
async function execute(key,msg){
 let a=msg.params.arguments || {};if(typeof a==='string')a=JSON.parse(a);
 const name=msg.params.name.replace(/^instabox_/,'');let schema=schemas.find(s=>s.name==='instabox_'+name);
 if(!schema)throw Error('Unknown tool');validate(a,schema.inputSchema.required.filter(k=>k!=='machine_id'));
 const endpoint='/v1/machines/'+encodeURIComponent(a.machine_id),q=p=>'?path='+encodeURIComponent(p);
 if(name==='file_upload'){
  const stat=await fs.promises.stat(a.local_path);if(!stat.isFile()||stat.size>MAX)throw Error('Local path is not a regular file or is too large');
  const hash=crypto.createHash('sha256');const stream=fs.createReadStream(a.local_path);stream.on('data',c=>hash.update(c));
  const out=await request(key,'PUT',endpoint+'/files'+q(a.remote_path),null,{size:stat.size,stream});
  const digest=hash.digest('hex');if(out.sha256!==digest || out.size!==stat.size)throw Error('Upload verification failed');
  return resultText(msg,JSON.stringify({path:out.path,bytes:out.size,sha256:digest}));
 }
 if(name==='file_download'){
  const response=await request(key,'GET',endpoint+'/files/content'+q(a.remote_path),null,{download:true});
  const tmp=a.local_path+'.part-'+crypto.randomBytes(8).toString('hex');let size=0,hash=crypto.createHash('sha256');
  try {const output=fs.createWriteStream(tmp,{flags:'wx',mode:0o600});response.on('data',c=>{size+=c.length;hash.update(c)});await new Promise((ok,no)=>pipeline(response,output,e=>e?no(e):ok()));
   if(response.headers['content-length'] && size!==Number(response.headers['content-length']))throw Error('Incomplete download');
   const digest=hash.digest('hex');await fs.promises.link(tmp,a.local_path);await fs.promises.unlink(tmp);return resultText(msg,JSON.stringify({path:a.local_path,bytes:size,sha256:digest}));
  }catch(e){response.destroy();await fs.promises.unlink(tmp).catch(()=>{});throw e;}
 }
 let argv;
 if(name==='android_screenshot')argv=['sh','-c','adb exec-out screencap -p | base64 -w0'];
 else if(name==='android_ui_tree'){const p='/data/local/tmp/leostryx-ui-'+crypto.randomBytes(8).toString('hex')+'.xml';argv=['sh','-c',`trap 'adb shell rm -f ${p} >/dev/null 2>&1' EXIT; adb shell uiautomator dump ${p} >/dev/null && adb exec-out cat ${p}`];}
 else if(name==='android_tap')argv=['adb','shell','input','tap',String(a.x),String(a.y)];
 else if(name==='android_swipe')argv=['adb','shell','input','swipe',String(a.x1),String(a.y1),String(a.x2),String(a.y2),String(a.duration_ms)];
 else if(name==='android_key')argv=['adb','shell','input','keyevent',String(a.keycode)];
 else if(name==='android_install')argv=['adb','install','-r',a.apk_path];
 const r=await request(key,'POST',endpoint+'/exec',Buffer.from(JSON.stringify({argv,timeoutSeconds:90})));
 if(r.exitCode!==0 || r.timedOut || r.truncated)throw Error('Android operation failed: '+(r.stderr||'exit '+r.exitCode)+(r.truncated?' (output truncated)':''));
 if(name==='android_screenshot'){
  const b=Buffer.from(r.stdout.replace(/\s/g,''),'base64');if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid screenshot');
  return rpcResult(msg,[{type:'image',mimeType:'image/png',data:b.toString('base64')}]);
 }
 return resultText(msg,r.stdout || 'OK');
}
module.exports={schemas,execute,resultText};
