import {norm,loose,valid} from './score.mjs';

export function linesFromTSV(tsv){
 const words=[];
 for(const line of (tsv||'').split('\n')){
  const cols=line.split('\t');
  if(cols[0]!=='5'||!cols[11]?.trim())continue;
  const x=+cols[6],y=+cols[7],w=+cols[8],h=+cols[9];
  words.push({x:x+w/2,y:y+h/2,h,w,conf:+cols[10],text:cols[11].trim()});
 }
 const lines=[];
 for(const word of words.sort((a,b)=>a.y-b.y)){
  const group=lines.slice(-3).reverse().find(l=>Math.abs(l.y-word.y)<Math.max(5,Math.min(l.h,word.h)*.59));
  if(group){
   group.y+=(word.y-group.y)/(group.words.length+1);
   group.h=Math.min(group.h,word.h);
   group.words.push(word);
  }else lines.push({y:word.y,h:word.h,words:[word]});
 }
 return lines.map(l=>{l.words.sort((a,b)=>a.x-b.x);l.text=l.words.map(w=>w.text).join(' ');return l;});
}
function near(a,b){
 if(a===b&&a.length)return true;
 if(a.length<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,diff=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue;}
  if(++diff>1)return false;
  if(a.length>=b.length)i++;
  if(b.length>=a.length)j++;
 }
 return diff+a.length-i+b.length-j<=1;
}
export function matchNick(line,teams){
 const tokens=line.words.map(w=>norm(w.text)), parts=[];
 for(let i=0;i<tokens.length;i++){
  for(let k=i+1;k<=Math.min(i+10,tokens.length);k++)parts.push(tokens.slice(i,k).join(' '));
 }
 const phrases = new Set(parts);
 const usable = val => norm(val).length>0 && phrases.has(norm(val));
 const exact=teams.filter(t=>usable(t.nick)||usable(t.name));
 if(exact.length===1){
  const t=exact[0];
  return {team:t.id,read:usable(t.nick)?t.nick:t.name};
 }
 if(exact.length>1)return {team:'',read:exact.map(t=>t.name).join(' / '),reason:'Beberapa tim cocok'};
 const possible=teams.filter(t=>parts.some(p=>loose(p).length>=2&&
   (near(loose(t.nick),loose(p))||near(loose(t.name),loose(p)))));
 return {team:'',read:'',reason:possible.length?'Mirip '+possible.map(t=>t.name+' ('+t.nick+')').join(' / '):''};
}
const killLabel=/^(kills?|eliminasi|eliminations?|elim|k\/d\/a|k\/a|kda|k|frags?)$/i;
const placeLabel=/^(rank|posisi|peringkat|place(?:ment)?|pos|rk|#)$/i;
const strip=s=>s.replace(/[:.,;|]+$/g,'');
const position=s=>{
 const n=s.match(/(?:#\s*|(?:rank|posisi|peringkat|placement)\s*:?\s*)(\d{1,2})(?=\s|$|\/|[.,|)])/i)?.[1]??s.match(/^\s*(\d{1,2})\s*\/\s*12\b/)?.[1];
 return valid(n,1,12)?+n:'';
};
const explicitTotal=s=>{
 const m=s.match(/\b(?:(?:total\s+(?:team\s+|tim\s+|squad\s+)?|team\s+|tim\s+|squad\s+)(?:kills?|eliminasi|eliminations?)|(?:kills?|eliminasi|eliminations?)\s+(?:tim|team|squad|total))\s*[:=]?\s*(\d{1,2})\b/i);
 return m?+m[1]:'';
};
function closestNumber(line,head,max,kind,others){
 if(!head)return '';
 const candidates=[];
 for(const w of line.words){
  let val=strip(w.text);
  if(kind==='place')val=val.replace(/^#/,'').replace(/\/12$/,'');
  else if(/^\d{1,2}\/\d{1,2}(\/\d{1,2})?$/.test(val))val=val.split('/')[0];
  if(!valid(val,kind==='place'?1:0,max))continue;
  const distance=Math.abs(w.x-head.x);
  if(distance>Math.max(head.w*.65,head.h*1.55,w.w*.65))continue;
  if(others.some(o=>o!==head&&Math.abs(w.x-o.x)<distance*.95))continue;
  candidates.push({distance,val:+val});
 }
 return candidates.length===1?candidates[0].val:'';
}
function oneValue(arr){
 const s=[...new Set(arr.filter(x=>x!==''))];
 return s.length===1?s[0]:'';
}
export function interpret(lines,teams,cells=null){
 const metadata=lines.map((l,i)=>{
  const nick=matchNick({...l,words:l.words.filter(w=>!/^#\d{1,2}$/.test(w.text))},teams);
  const k=l.words.find(w=>killLabel.test(strip(w.text)));
  const p=l.words.find(w=>placeLabel.test(strip(w.text)));
  return {...l,i,nick,k,p,rank:position(l.text),total:explicitTotal(l.text)};
 });
 const header=metadata.find(l=>l.total===''&&l.k&&(l.p||/\b(nama|tim|team|nick(?:name)?|player|squad|dmg|damage|assist|name|pemain|perwakilan)\b/i.test(l.text)))
  ||metadata.find(l=>l.k&&!l.nick.team&&l.total===''&&l.words.length<4);
 const pHead=header?.p||metadata.find(l=>l.p&&l.rank===''&&l.words.length>1)?.p;
 // "TEAM KILLS" is a single column even when Tesseract splits it into two words.
 const killIndex=header?.words.indexOf(header.k)??-1;
 const unit=header?.words[killIndex-1];
 const suffix=header?.words[killIndex+1];
 const teamWord=w=>/^(team|tim|squad|total)$/i.test(strip(w?.text||''));
 const adjacent=[unit,suffix].find(w=>teamWord(w)&&Math.abs(w.x-header.k.x)<(w.w+header.k.w)/2+header.k.h*1.5);
 const killHead=adjacent?{x:(adjacent.x+header.k.x)/2,w:Math.abs(adjacent.x-header.k.x)+(adjacent.w+header.k.w)/2,h:header.k.h}:header?.k;
 const neighbors=header?.words.filter(w=>w!==adjacent&&w!==header.k)||[];
 // Keep likely team or nickname cells for registration when no roster entry matches.
 const nameHeads=neighbors.filter(w=>/^(nick(?:name)?|name|nama|tim|team|squad|pemain|player)$/i.test(strip(w.text)));
 function candidate(line){
  if(!nameHeads.length)return '';
  const parts=line.words.filter(word=>{
   if(/^#?\d{1,4}([.,]\d+)?$/.test(word.text))return false;
   const heads=[...neighbors,killHead].filter(Boolean);
   const closest=heads.sort((a,b)=>Math.abs(a.x-word.x)-Math.abs(b.x-word.x))[0];
   return nameHeads.includes(closest);
  });
  return parts.map(w=>w.text).join(' ').slice(0,64);
 }
 const rows=metadata.map(l=>{
  const eligible=!header||l.i>header.i;
  const byCol=eligible?closestNumber(l,pHead,12,'place',header?.words||[]):'';
  const kills=eligible?closestNumber(l,killHead,99,'kill',neighbors):'';
  const place=l.rank||byCol;
  if(cells&&eligible&&killHead&&kills===''&&l.total===''&&(place||l.nick.team||l.words.some(w=>/\p{L}/u.test(w.text)&&w.x<killHead.x-killHead.w))){
   const h=l.words.map(w=>w.h).sort((a,b)=>a-b)[Math.floor(l.words.length/2)];
   const width=Math.max(killHead.w*.7,2.9*h);
   const col=neighbors.map(o=>Math.abs(killHead.x-o.x)).sort((a,b)=>a-b)[0];
   if(h>=7&&!/k\/d\/a|kda/i.test(killHead.text||'')&&h<=killHead.h*2.6&&cells.length<16){
    cells.push({x:killHead.x,y:l.y,h,w:Math.min(width,col*.81||width),index:l.i});
   }
  }
  return {...l,place,kills:l.rescan??kills,candidate:eligible?candidate(l):''};
 });
 const ranked=rows.filter(l=>l.place!=='');
 const division=rows.find(l=>/#?\s*\d{1,2}\s*\/\s*(?:12|48|50)\b/.test(l.text)&&l.place!=='');
 const booyah=metadata.some(l=>/\bBOOYAH\b/i.test(l.text));
 const single=(!!division&&ranked.length===1)||(!pHead&&ranked.length<2&&(booyah||ranked.length===1||metadata.some(l=>l.total!=='')));
 const byTeam=header&&/\b(tim|team|squad)\b/i.test(header.text)&&!/\b(player|pemain)\b/i.test(header.text);
 const playerHeader=header&&!adjacent&&!byTeam&&/\b(damage|dmg|revive|assist|pemain|player|survival|kda)\b|k\/d\/a/i.test(header.text);
 function group(block,place,groupLine){
  const nickRows=block.filter(l=>l.nick.team);
  const ids=[...new Set(nickRows.map(l=>l.nick.team))];
  const rep=nickRows[0]||block.find(l=>l.nick.reason)||groupLine||block.find(l=>l.place);
  const team=ids.length===1?ids[0]:'';
  const reason=ids.length>1?'Ada lebih dari satu nick perwakilan':!team?(rep?.nick.reason||'Nick tidak cocok'):'';
  const totals=block.map(l=>l.total).filter(n=>n!=='');
  let kills=oneValue(totals), detail='';
  const players=block.filter(l=>l.kills!==''&&l.i>header?.i&&l.total===''&&l!==groupLine&&l.words.some(w=>/\p{L}/u.test(w.text)&&!killLabel.test(w.text))&&!/\b(total|rank|back|share|kembali|lobby)\b/i.test(l.text));
  if(players.length===4&&(players.some(l=>l.nick.team===team&&team)||(!team&&place))&&!pHead&&!adjacent){
   const sum=players.reduce((n,l)=>n+l.kills,0);
   if(kills!==''&&kills!==sum){kills='';detail='Total berbeda dari jumlah 4 pemain';}
   else if(!totals.length&&sum<=99){kills=sum;detail='Kill 4 pemain ('+players.map(l=>l.kills).join(' + ')+')';}
  }
  if(kills===''&&!totals.length&&groupLine&&groupLine.kills!==''&&!playerHeader&&(groupLine.nick.team||adjacent||byTeam||pHead))kills=groupLine.kills;
  if(kills===''&&totals.length===0&&!detail)detail='Cek total kill tim';
  const guessed=groupLine?.candidate||rep?.candidate||'';
  const names=players.map(line=>line.candidate).filter(Boolean);
  return {team,place,kills,read:rep?.nick.read||guessed||rep?.text.slice(0,72)||'',candidate:guessed,
    ...(names.length>1?{names}:{}),reason,detail};
 }
 if (ranked.length===1 && pHead && !division && !playerHeader) {
  const line=ranked[0];
  return [group([line],line.place,line)];
 }
 if(single){
  const place=oneValue([...ranked.map(l=>l.place),booyah?1:'']);
  return [group(rows,place,adjacent?rows.find(l=>l.nick.team&&l.kills!==''):null)];
 }
 if(ranked.length&&(!playerHeader||pHead||ranked.length>1)){
  return ranked.slice(0,12).map((l,i)=>{
   const next=ranked[i+1]?.i??rows.length;
   const block=rows.slice(l.i,next);
   if(!playerHeader&&l.kills!==''&&(l.nick.team||block.length===1||byTeam))return group([l],l.place,l);
   return group(block,l.place,l);
  });
 }
 const matches=rows.filter(l=>l.nick.team||l.nick.reason);
 if(matches.length){
  if(playerHeader||!adjacent&&!pHead)return [group(rows,'',null)];
  return matches.slice(0,12).map(l=>group([l],'',l));
 }
 return [];
}
export function mergeReads(a,b){
 const quality=arr=>arr.reduce((n,r)=>n+(r.team?7:0)+(r.place!==''?1:0)+(r.kills!==''?2:0),0);
 if(quality(b)>quality(a))[a,b]=[b,a];
 const merged=a.map(r=>{
  const conflict=b.find(x=>r.team&&x.team&&r.place!==''&&r.place===x.place&&x.team!==r.team);
  if(conflict)return {...r,team:'',kills:'',reason:'Dua bacaan berbeda untuk posisi yang sama. Periksa nick dan kill tim.'};
  const same=b.filter(x=>r.team?x.team===r.team:r.place!==''&&x.place===r.place);
  const other=same.length===1?same[0]:null;
  if(!other)return {...r,detail:[r.detail,'Cek kembali hasil scan'].filter(Boolean).join(' · ')};
  const row={...r};
  const discrepancies=[];
  for(const field of ['place','kills']){
   if(other[field]===r[field])continue;
   if(r[field]!==''&&other[field]!==''){
    discrepancies.push((field==='place'?'Posisi':'Kill')+' terbaca '+r[field]+' atau '+other[field]);row[field]='';
   }else if(r[field]===''&&!/berbeda/.test(r.detail||''))row[field]=other[field];
  }
  if(other.team&&row.team&&row.kills!==''&&r.kills!==other.kills)row.detail='Cek ulang kill, hanya satu hasil scan terbaca';
  if(discrepancies.length)row.detail=discrepancies.join(' · ');
  if(!row.team&&other.team)row.reason='Cek nick '+other.read;
  if([r,other].some(v=>/Total berbeda/.test(v.detail||''))){row.kills='';row.detail='Total berbeda dari jumlah 4 pemain';}
  return row;
 });
 for(const r of b){
  if(r.team&&r.place!==''&&!merged.some(x=>x.team===r.team||x.place===r.place)&&merged.length<12)
   merged.push({...r,detail:'Cek kembali hasil scan'});
 }
 return merged;
}
