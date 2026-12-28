'use strict';
// Print only. No reads/writes of existing user configuration.
const fs=require('node:fs'),path=require('node:path'),{parseArgs}=require('node:util');
const {projectOK}=require('./leostryx_common/private.cjs');
const {values:a}=parseArgs({options:{
  project:{type:'string'},pageindex:{type:'boolean'},docs:{type:'boolean'},worker:{type:'boolean'},
  'enable-writes':{type:'boolean'},custom:{type:'boolean'},'only-docs':{type:'boolean'}
}});
const home=process.env.HOME,prefix=process.env.PREFIX;
function safe(s){return typeof s==='string'&&path.isAbsolute(s)&&!/[|,\x00-\x1f]/.test(s);}
if(!projectOK(a.project)||![home,prefix,__dirname].every(safe))throw Error('Absolute app paths and a project ID required');
const memory=!a['only-docs'];
const docs=a.docs||a['only-docs'];
if((a.worker||a.pageindex)&&!docs)throw Error('Inconsistent flags');
const command=[path.join(home,'runtime/bin/node'),path.join(prefix,'bin/node')].find(p=>{
  try{fs.accessSync(p,fs.constants.X_OK);return fs.statSync(p).isFile();}catch{return false;}
});
if(!command)throw Error('Use a Leostryx shell with Node installed. Run the probes first.');
const common={
  LD_LIBRARY_PATH:path.join(prefix,'lib'),
  PATH:path.join(prefix,'bin')+':'+path.join(home,'runtime/bin')+':/system/bin',
  NODE_PATH:path.join(prefix,'lib/node_modules')
};
const servers={};
function add(type,script,args,env={}){
  const full=path.join(__dirname,script);
  fs.accessSync(full,fs.constants.R_OK);
  const flags=type==='docs'&&a.worker?['--wasm-max-mem-pages=1536']:[];
  servers['leostryx-'+type+'-'+a.project]={command,args:[...flags,full,...args],env:{...common,...env}};
}
const data=path.join(home,'leostryx-data');
if(memory)add('memory','leostryx_memory/server.cjs',['--root',path.join(data,'memory'),'--project',a.project,...(a['enable-writes']?['--enable-writes']:[])]);
if(docs)add('docs','local-docs/server.mjs',[...(a.worker?['--worker']:[]),...(a.pageindex?['--pageindex']:[])],
  {LEO_DOC_ROOT:path.join(data,a.project,'docs'),LEO_ANYMD_ENGINE_DIR:path.join(data,'anymd-engine')});
if(a.custom){
  // Exact command format expected by agy_tools.sh op_mcp. Common defaults are added upstream.
  for(const [name,s] of Object.entries(servers)){
    const env=Object.entries(s.env).filter(([k])=>!Object.hasOwn(common,k)).map(([k,v])=>k+'='+v);
    console.log('add-custom '+name+' '+s.command+'|'+s.args.join(',')+'|'+env.join(','));
  }
}else console.log(JSON.stringify({mcpServers:servers},null,2));
