'use strict';
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs'),path=require('node:path');
const {stem}=require('./russian.cjs');
const {fields,fail,InputError}=require('../leostryx_common/stdio.cjs');
const {checkFile,privateDir,projectOK}=require('../leostryx_common/private.cjs');
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const terms=s=>(norm(s).match(/[\p{L}\p{N}_]+/gu)||[]).map(stem);
const fold=s=>s.normalize('NFC').toLowerCase().trim(); // Preserve ё, punctuation and C++ / C#.
const secret=/(?:-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+\S{6,}|\b(?:sk-[A-Za-z\d_-]{12,}|gh[pousr]_[A-Za-z\d]{16,}|AKIA[A-Z\d]{16})|(?:api[_-]?key|password|passwd|access[_-]?token|пароль|токен)\s*[:=]\s*\S+|:\/\/[^/\s:@]+:[^/\s@]+@)/i;
const APP_ID=0x4c535831,MAX_BYTES=64*1024*1024;
function str(x,max=256){
  if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(x)
      ||secret.test(x.normalize('NFKC')))fail('Invalid length, control character or possible credential');
  return x.trim();
}
function ident(n){
  if(!Number.isSafeInteger(n)||n<=0)fail('Expected positive integer');
  return n;
}
function decisionDate(d,created){
  if(d===undefined)return created.slice(0,10);
  if(typeof d!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)
    ||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)
    fail('Expected a real YYYY-MM-DD date');
  return d;
}
const SCHEMA=[
  'CREATE TABLE records(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,'+
    'source TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL,decided_on TEXT,status TEXT NOT NULL,'+
    'supersedes INTEGER UNIQUE REFERENCES records(id))',
  'CREATE TABLE labels(label TEXT NOT NULL,record_id INTEGER NOT NULL REFERENCES records(id),display TEXT NOT NULL,PRIMARY KEY(label,record_id))',
  'CREATE TABLE alias(a TEXT NOT NULL,b TEXT NOT NULL,PRIMARY KEY(a,b))',
  'CREATE INDEX alias_b ON alias(b)',
  "CREATE VIRTUAL TABLE idx USING fts5(original,stemmed,tokenize='unicode61')",
  'PRAGMA application_id='+APP_ID,'PRAGMA user_version=1'
].join(';');

class MemoryStore{
  constructor(root,project,writable=false){
    if(!projectOK(project)||typeof writable!=='boolean')fail('Invalid operator configuration');
    const folder=privateDir(root,writable);
    const file=path.join(folder,project+'.sqlite');
    let missing=false;
    for(const suffix of ['', '-journal','-wal','-shm']){
      try{checkFile(fs.lstatSync(file+suffix),MAX_BYTES);}
      catch(e){
        if(e.code!=='ENOENT')throw e;
        if(!suffix)missing=true;
      }
    }
    if(missing){
      if(!writable)fail('Initialize project memory first');
      fs.closeSync(fs.openSync(file,'wx',0o600));
    }
    const db=new DatabaseSync(file,{readOnly:!writable,allowExtension:false});
    this.db=db;this.writable=writable;
    try{
      db.exec('PRAGMA busy_timeout=1200;PRAGMA foreign_keys=ON;PRAGMA trusted_schema=OFF;PRAGMA temp_store=MEMORY;');
      const v=db.prepare('PRAGMA user_version').get().user_version;
      const marker=db.prepare('PRAGMA application_id').get().application_id;
      if(v===0&&marker===0&&writable&&!db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get())
        this.tx(()=>db.exec(SCHEMA));
      else if(v!==1||marker!==APP_ID)fail('Unsupported memory schema');
      if(writable){
        const pageSize=db.prepare('PRAGMA page_size').get().page_size;
        db.exec('PRAGMA max_page_count='+Math.floor(MAX_BYTES/pageSize));
      }else db.exec('PRAGMA query_only=ON');
    }catch(e){db.close();throw e;}
  }
  tx(fn){
    this.db.exec('BEGIN IMMEDIATE');
    try{const out=fn();this.db.exec('COMMIT');return out;}
    catch(e){if(this.db.isTransaction!==false)this.db.exec('ROLLBACK');throw e;}
  }
  put(a){
    if(!this.writable)fail('Read only');
    fields(a,['kind','title','body','source','reason','decided_on','status','names','supersedes']);
    const {kind='note',status='active',names=[]}=a;
    if(!['note','decision'].includes(kind)||!['active','proposed','rejected'].includes(status))fail('Invalid kind/status');
    const title=str(a.title,256),body=str(a.body,8192),source=str(a.source,512);
    if(kind!=='decision'&&(a.reason!==undefined||a.decided_on!==undefined||a.supersedes!==undefined||status!=='active'))
      fail('Decision fields on a note');
    const created=new Date().toISOString();
    const reason=kind==='decision'?str(a.reason,2048):'';
    const date=kind==='decision'?decisionDate(a.decided_on,created):null;
    if(!Array.isArray(names)||names.length>20)fail('At most 20 names');
    const labels=names.map(x=>str(x,100));
    const old=a.supersedes===undefined?null:ident(a.supersedes);
    return this.tx(()=>{
      if(old!==null){
        const prior=this.db.prepare("SELECT decided_on FROM records WHERE id=? AND kind='decision' AND status='active'").get(old);
        if(status!=='active'||!prior||date<prior.decided_on)fail('Replacement requires an active decision and chronological date');
        this.db.prepare("UPDATE records SET status='superseded' WHERE id=?").run(old);
      }
      const query='INSERT INTO records(kind,title,body,source,reason,created,decided_on,status,supersedes) VALUES(?,?,?,?,?,?,?,?,?)';
      const id=Number(this.db.prepare(query).run(kind,title,body,source,reason,created,date,status,old).lastInsertRowid);
      const raw=[title,body,reason,...labels].join(' ');
      this.db.prepare('INSERT INTO idx(rowid,original,stemmed) VALUES(?,?,?)').run(id,raw,terms(raw).join(' '));
      const ins=this.db.prepare('INSERT OR IGNORE INTO labels VALUES(?,?,?)');
      for(const s of labels)ins.run(fold(s),id,s);
      return {id};
    });
  }
  alias(a){
    if(!this.writable)fail('Read only');
    fields(a,['left','right']);
    const word=x=>{
      const s=norm(str(x,64));
      if(!/^[\p{L}\p{N}_]+$/u.test(s))fail('One token per synonym');
      return stem(s);
    };
    const pair=[word(a.left),word(a.right)].sort();
    if(pair[0]===pair[1])fail('Terms already equivalent');
    return this.tx(()=>{
      if(this.db.prepare('SELECT 1 FROM alias WHERE a=? AND b=?').get(...pair))return {ok:true};
      for(const s of pair)if(this.db.prepare('SELECT count(*) n FROM alias WHERE a=? OR b=?').get(s,s).n>=8)
        fail('Synonym expansion limit');
      this.db.prepare('INSERT INTO alias VALUES(?,?)').run(...pair);
      return {ok:true};
    });
  }
  get(a){
    fields(a,['id']);
    const id=ident(a.id);
    const r=this.db.prepare('SELECT *, (SELECT id FROM records newer WHERE newer.supersedes=records.id) AS superseded_by FROM records WHERE id=?').get(id);
    if(!r)fail('Record not found');
    r.names=this.db.prepare('SELECT display FROM labels WHERE record_id=? ORDER BY label').all(id).map(x=>x.display);
    return r;
  }
  search(a){
    fields(a,['query','limit','mode','include_history']);
    const q=str(a.query,256),{limit=6,mode='words'}=a;
    if(ident(limit)>15||!['words','exact_name'].includes(mode))fail('Invalid search options');
    if(a.include_history!==undefined&&typeof a.include_history!=='boolean')fail('Expected boolean');
    const current=a.include_history===true?'':" AND r.status='active'";
    const projection='r.id,r.title,r.source,r.kind,r.status,r.created,r.decided_on,r.supersedes,substr(r.body,1,256) AS excerpt';
    if(mode==='exact_name')
      return this.db.prepare('SELECT '+projection+' FROM labels l JOIN records r ON r.id=l.record_id WHERE l.label=?'+current+' ORDER BY r.id DESC LIMIT ?').all(fold(q),limit);
    const labels=[...new Set(terms(q))];
    if(labels.length>16||!labels.length)fail('Expected 1..16 query tokens');
    const stmt=this.db.prepare('SELECT CASE WHEN a=? THEN b ELSE a END AS val FROM alias WHERE a=? OR b=? LIMIT 8');
    const groups=labels.map(t=>[t,...stmt.all(t,t,t).map(r=>r.val)]);
    if(this.backend){
      const ids=this.backend.search(groups);
      const select=this.db.prepare('SELECT '+projection+' FROM records r WHERE r.id=?'+current);
      const results=ids.map(id=>select.get(id)).filter(Boolean).slice(0,limit);
      this.backend.check();
      return results;
    }
    const expr=groups.map(group=>'('+group.map(x=>'"'+x.replace(/"/g,'""')+'"').join(' OR ')+')').join(' AND ');
    return this.db.prepare('SELECT '+projection+' FROM idx JOIN records r ON r.id=idx.rowid WHERE idx MATCH ?'+current+
      ' ORDER BY bm25(idx,1,2),r.id DESC LIMIT ?').all(expr,limit);
  }
  close(){try{this.backend?.close();}finally{this.db.close();}}
}
module.exports={MemoryStore,InputError};
