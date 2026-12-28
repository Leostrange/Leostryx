'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {stem}=require('../../app/assets/web/mcp/leostryx_memory/russian.cjs');
function read(file,digest){
  const data=fs.readFileSync(file);
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),digest,'Unexpected Snowball test file');
  return data.toString().trimEnd().split('\n');
}
const voc=read(process.argv[2],'6e4cd2ed5c908fe3d4cabaa74a088d9043cb626417c1eadc2c157cafbf9772a0');
const ref=read(process.argv[3],'c6265f9071e41b24590d567ea69181f5781790930907c77b28044f1d71b1bab3');
assert.equal(voc.length,ref.length);
for(const [i,w] of voc.entries())assert.equal(stem(w),ref[i],w);
console.log('Snowball Russian reference, '+voc.length+' words, 0 mismatches');
