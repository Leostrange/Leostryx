'use strict';
const {TextDecoder}=require('node:util');
const zlib=require('node:zlib');
const {fail}=require('../leostryx_common/stdio.cjs');
const limit=2097152;
const utf8=new TextDecoder('utf-8',{fatal:true});
const formats={'.docx':'word/document.xml','.xlsx':'xl/workbook.xml','.pptx':'ppt/presentation.xml'};
const textTypes=new Set(['.txt','.md','.csv','.tsv','.html']);
function requireSafe(ok){if(!ok)fail('Unsupported or unsafe document');}

// Conservative OOXML subset. No member is extracted to a path.
// Cross-check local headers against the central directory before invoking WASM.
function office(data,required){
  const end=data.length-22;
  const u16=i=>data.readUInt16LE(i),u32=i=>data.readUInt32LE(i);
  requireSafe(end>=30&&u32(0)===0x04034b50&&u32(end)===0x06054b50&&u32(end+4)===0&&u16(end+20)===0);
  const count=u16(end+10),start=u32(end+16);
  requireSafe(count>=2&&count<=256&&u16(end+8)===count&&start+u32(end+12)===end);
  const names=new Set(),ranges=[];
  let central=start,total=0;
  for(let entry=0;entry<count;entry++){
    requireSafe(central+46<=end&&u32(central)===0x02014b50);
    const flags=u16(central+8),method=u16(central+10),crc=u32(central+16);
    const packed=u32(central+20),size=u32(central+24),nameSize=u16(central+28);
    const local=u32(central+42),mode=u32(central+38)>>>16;
    const after=central+46+nameSize+u16(central+30)+u16(central+32);
    requireSafe((flags&~0x0806)===0&&(method===0||method===8)&&u16(central+34)===0&&
      (mode&0xf000)!==0xa000&&nameSize>0&&nameSize<=256&&after<=end&&local+30<=start);
    const name=utf8.decode(data.subarray(central+46,central+46+nameSize));
    requireSafe(!names.has(name.toLowerCase())&&!/[\x00-\x1f\\:%]/.test(name)&&
      !name.startsWith('/')&&!name.includes('//')&&!name.split('/').some(s=>s==='..'||s==='.')&&
      !/(?:^|\/)(?:embeddings|activex|externallinks)\//i.test(name)&&
      !/\.(?:zip|rar|7z|exe|dll|bin|docm|xlsm|pptm|docx|xlsx|pptx)$/i.test(name));
    names.add(name.toLowerCase());
    requireSafe(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method&&
      u32(local+14)===crc&&u32(local+18)===packed&&u32(local+22)===size&&
      u16(local+26)===nameSize&&data.subarray(local+30,local+30+nameSize).equals(data.subarray(central+46,central+46+nameSize)));
    const begin=local+30+nameSize+u16(local+28);
    total+=size;
    requireSafe(begin+packed<=start&&size<=4194304&&total<=12582912&&
      size<=100*Math.max(1,packed)&&(method!==0||packed===size));
    ranges.push([local,begin+packed]);
    const src=data.subarray(begin,begin+packed);
    const decoded=method===0?src:zlib.inflateRawSync(src,{maxOutputLength:Math.max(1,size)});
    requireSafe(decoded.length===size&&zlib.crc32(decoded)===crc&&
      !(decoded.length>=4&&decoded.readUInt32LE(0)===0x04034b50));
    if(/\.(?:rels|xml)$/i.test(name)){
      const xml=utf8.decode(decoded);
      requireSafe(!/[\x00-\x08\x0b\x0c\x0e-\x1f]|<!DOCTYPE|<!ENTITY/i.test(xml));
      if(/\.rels$/i.test(name))requireSafe(!/TargetMode\s*=\s*["'](?!Internal["'])|Target\s*=\s*["'](?:[a-z]+:|\/\/)|&#/i.test(xml));
    }
    central=after;
  }
  ranges.sort((a,b)=>a[0]-b[0]);
  requireSafe(central===end&&ranges[0][0]===0&&ranges.at(-1)[1]===start&&
    ranges.every((r,i)=>i===0||ranges[i-1][1]===r[0])&&names.has('[content_types].xml')&&names.has(required));
}
function validate(ext,input){
  requireSafe(typeof ext==='string'&&Buffer.isBuffer(input)&&input.length>0&&input.length<=limit);
  if(Object.hasOwn(formats,ext))return office(input,formats[ext]);
  requireSafe(!input.includes(Buffer.from([0x50,0x4b,0x03,0x04]))&&!input.includes(Buffer.from([0x50,0x4b,0x05,0x06])));
  const pdf=input.subarray(0,5).toString('latin1')==='%PDF-';
  if(ext==='.pdf'){
    requireSafe(pdf&&input.subarray(-4096).includes('%%EOF'));
    const raw=input.toString('latin1');
    requireSafe(!/\/(?:EmbeddedFiles?|JavaScript|JS|Launch|RichMedia|XFA)\b/i.test(raw));
    for(const m of raw.matchAll(/\/Count\s+(\d+)/g))requireSafe(Number(m[1])<=500);
    return;
  }
  requireSafe(!pdf&&textTypes.has(ext)&&!input.includes(0));
  requireSafe(!/[\u0001-\u0008\u000B\u000E-\u001F]/.test(utf8.decode(input)));
}
module.exports={validate,limit};
