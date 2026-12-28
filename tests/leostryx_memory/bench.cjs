'use strict';
const {MemoryStore}=require('../../app/assets/web/mcp/leostryx_memory/store.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{performance}=require('node:perf_hooks');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lsx-bench-')),db=new MemoryStore(root,'bench',true);
try{
  for(let i=0;i<1000;i++)db.put({title:'Задача '+i,body:'Проверка локального хранения заявок раздел'+(i%40),source:'project:bench/'+i,names:['Мастер-'+i]});
  db.alias({left:'заявка',right:'заявок'});
  for(const s of [{query:'раздел18 заявка'},{mode:'exact_name',query:'Мастер-675'}]){
    const times=[];
    for(let i=0;i<250;i++){
      const t=performance.now();
      if(!db.search(s).length)throw Error('Empty result');
      if(i>=20)times.push(performance.now()-t);
    }
    times.sort((a,b)=>a-b);
    console.log(s,times.length,'p50_ms',times[Math.floor(times.length*.5)].toFixed(3),'p95_ms',times[Math.floor(times.length*.95)].toFixed(3));
  }
}finally{db.close();fs.rmSync(root,{recursive:true,force:true});}
