// Independent implementation of https://snowballstem.org/algorithms/russian/stemmer.html
'use strict';
const v=/[аеиоуыэюя]/;
const words=s=>s.split(' ').sort((a,b)=>b.length-a.length);
const ger=words('в вши вшись ив ивши ившись ыв ывши ывшись');
const adj=words('ее ие ые ое ими ыми ей ий ый ой ем им ым ом его ого ему ому их ых ую юю ая яя ою ею');
const part=words('ем нн вш ющ щ ивш ывш ующ');
const verb=words('ла на ете йте ли й л ем н ло но ет ют ны ть ешь нно ила ыла ена ейте уйте ите или ыли ей уй ил ыл им ым ен ило ыло ено ят ует уют ит ыт ены ить ыть ишь ую ю');
const noun=words('а ев ов ие ье е иями ями ами еи ии и ией ей ой ий й иям ям ием ем ам ом о у ах иях ях ы ь ию ью ю ия ья я');
const group=s=>new Set(s.split(' '));
const g1=group('в вши вшись'),p1=group('ем нн вш ющ щ'),v1=group('ла на ете йте ли й л ем н ло но ет ют ны ть ешь нно');
function stem(input){
  const word=input.toLowerCase().replace(/ё/g,'е');
  if(!/^[а-я]+$/.test(word))return word;
  const rv=word.search(v)+1;
  if(!rv)return word;
  const reg=i=>{for(let k=i+1;k<word.length;k++)if(v.test(word[k-1])&&!v.test(word[k]))return k+1;return word.length;};
  const r2=reg(reg(0));let rest=word.slice(rv);
  function cut(ends,conditional){
    const e=ends.find(s=>rest.endsWith(s));if(!e)return false;
    const pre=rest.slice(0,-e.length);
    if(conditional?.has(e)&&!/[ая]$/.test(pre))return false;
    rest=pre;return true;
  }
  if(!cut(ger,g1)){
    cut(['ся','сь']);
    if(cut(adj))cut(part,p1);
    else if(!cut(verb,v1))cut(noun);
  }
  cut(['и']);
  const suffix=['ость','ост'].find(s=>rest.endsWith(s));
  if(suffix&&rv+rest.length-suffix.length>=r2)cut([suffix]);
  if(rest.endsWith('нн'))rest=rest.slice(0,-1);
  else if(cut(['ейше','ейш'])){if(rest.endsWith('нн'))rest=rest.slice(0,-1);}
  else cut(['ь']);
  return word.slice(0,rv)+rest;
}
module.exports={stem};
