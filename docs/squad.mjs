import {norm,loose} from './score.mjs';

// The full Battle Royale results screen has two panels. Each contains
// two aligned kill columns and two stacked player rows per squad.
// Detect the repeating gold digit shapes, independent of the image scale.
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

function components({data,width:w,height:h}){
 const mask=new Uint8Array(w*h);
 for(let i=0;i<mask.length;i++){
  const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
  if(r>130&&g>105&&r-b>68&&g-b>42&&r>g*.91&&r<g*1.5)mask[i]=1;
 }
 const boxes=[];
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;
  const q=[i];mask[i]=0;
  let l=w,t=h,r=0,b=0,n=0;
  while(q.length){
   const k=q.pop(),x=k%w,y=Math.floor(k/w);n++;
   if(x<l)l=x;if(x>r)r=x;if(y>b)b=y;if(y<t)t=y;
   for(const j of [k-1,k+1,k-w,k+w,k+1-w,k+1+w,k-1-w,k-1+w])if(mask[j]){q.push(j);mask[j]=0;}
  }
  const bw=r-l+1,bh=b-t+1;
  if(bh>=Math.max(6,h*.012)&&bh<h*.052&&bw/bh>.12&&bw/bh<1.65&&n>.12*bw*bh)
   boxes.push({l,t,r,b,w:bw,h:bh,x:(l+r)/2,y:(t+b)/2});
 }
 return boxes;
}
function findColumns(blobs){
 const clusters=[];
 for(const b of blobs){
  const c=clusters.find(c=>Math.abs(c.x-b.x)<b.h*.65&&b.h>c.h*.67&&b.h<c.h*1.42);
  if(c){
   c.x=(c.x*c.boxes.length+b.x)/(c.boxes.length+1);
   c.h=(c.h*c.boxes.length+b.h)/(c.boxes.length+1);
   c.boxes.push(b);
  }else clusters.push({x:b.x,h:b.h,boxes:[b]});
 }
 const best=clusters.map(c=>{
  const boxes=blobs.filter(b=>Math.abs(c.x-b.x)<c.h*.85&&b.h>=c.h*.72&&b.h<c.h*1.32);
  const ys=[];
  for(const b of boxes.sort((a,b)=>a.y-b.y)){
   const last=ys.at(-1);
   if(!last||b.y-last.y>c.h*.5)ys.push({...b});
   else{
    last.l=Math.min(last.l,b.l);last.r=Math.max(last.r,b.r);last.w=last.r-last.l+1;last.x=(last.l+last.r)/2;
   }
  }
  return {...c,ys};
 }).filter(c=>c.ys.length>=5&&c.ys.length<=15).sort((a,b)=>b.ys.length-a.ys.length);
 const chosen=[];
 for(const c of best){
  if(chosen.every(v=>Math.abs(c.x-v.x)>c.h*6))chosen.push(c);
  if(chosen.length===4)break;
 }
 return chosen.sort((a,b)=>a.x-b.x);
}

// Template strokes in a unit rectangle, used for the narrow scoreboard type.
const T=[.12,.06,.88,.06],M=[.14,.50,.86,.50],B=[.12,.94,.88,.94],
 LU=[.12,.08,.12,.49],LL=[.12,.5,.12,.92],RU=[.88,.08,.88,.49],RL=[.88,.5,.88,.92];
const strokes=[
 [T,LU,LL,B,RU,RL],
 [[.25,.2,.73,.06],[.73,.06,.73,.94]],
 [T,[.88,.05,.88,.37],[.88,.37,.12,.6],[.12,.6,.12,.94],B],
 [T,RU,M,RL,B],
 [[.78,.06,.78,.94],[.78,.06,.08,.68],[.08,.68,.96,.68]],
 [T,LU,M,RL,B],
 [[.68,.05,.12,.45],M,LL,RL,B],
 [T,[.88,.06,.32,.95]],
 [T,M,B,LU,LL,RU,RL],
 [T,LU,RU,M,[.88,.5,.28,.95]]
];
function strokeDistance(x,y,[a,b,c,d]){
 const t=clamp(((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2),0,1);
 return Math.hypot((x-a-t*(c-a))*.54,y-b-t*(d-b));
}
const masks=strokes.map(segments=>Array.from({length:12*20},(_,idx)=>{
 const x=(idx%12+.5)/12,y=(Math.floor(idx/12)+.5)/20;
 return clamp(1.65-Math.min(...segments.map(s=>strokeDistance(x,y,s)))*15,0,1);
}));
function digit(frame,bb){
 const {data,width}=frame;
 const vals=[];
 for(let y=0;y<20;y++)for(let x=0;x<12;x++){
  const xx=bb.l+Math.floor((x+.5)*bb.w/12),yy=bb.t+Math.floor((y+.5)*bb.h/20);
  const j=(yy*width+xx)*4;
  vals.push((data[j]+data[j+1])*.5);
 }
 const sorted=vals.slice().sort((a,b)=>a-b);
 const dark=sorted[18],light=sorted[224];
 if(light-dark<38)return null;
 if(bb.w/bb.h<.37){
  // Compression sometimes erases the color from the ends of a 3.
  // A real 1 has no horizontal stroke at the bottom.
  const px=Math.round(bb.r-bb.h*.39);
  const stroke=y=>{
   const j=(y*width+px)*4;
   return (data[j]+data[j+1])*.5>dark+(light-dark)*.47;
  };
  if(stroke(bb.b)||stroke(bb.b-1)){
   const w=Math.round(.53*bb.h);
   return digit(frame,{...bb,l:bb.r-w+1,w});
  }
  return 1;
 }
 const costs=masks.map((m,n)=>({n,c:m.reduce((sum,v,i)=>sum+(v-clamp((vals[i]-dark)/(light-dark),0,1))**2,0)/m.length})).sort((a,b)=>a.c-b.c);
 const block=(x0,x1,y0,y1)=>{
  let s=0,n=0;
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){s+=clamp((vals[j*12+i]-dark)/(light-dark),0,1);n++;}
  return s/n;
 };
 const four=costs.find(v=>v.n===4);
 if(four.c<.245&&four.c-costs[0].c<.02&&block(2,8,12,14)>.56&&block(0,5,17,19)<.25&&block(6,9,5,9)>.4)return 4;
 if(costs[0].c>.205||costs[1].c-costs[0].c<.009)return null;
 return costs[0].n;
}
function readKills(frame,bb){
 if(!bb)return null;
 if(bb.w<=.73*bb.h)return digit(frame,bb);
 if(bb.w>bb.h*1.42)return null;
 const {width,data}=frame;
 // Split two-digit scores along the darkest vertical gap.
 let split=0,low=Infinity;
 for(let x=bb.l+Math.floor(bb.w*.31);x<=bb.l+bb.w*.69;x++){
  let s=0;
  for(let y=bb.t;y<=bb.b;y++)s+=data[(width*y+x)*4];
  if(s<low){low=s;split=x;}
 }
 const a=digit(frame,{...bb,w:split-bb.l,r:split-1}),b=digit(frame,{...bb,w:bb.r-split,l:split+1});
 return a&&b!=null?a*10+b:null;
}
function panelRows(left,right,frame){
 const height=median([...left.ys,...right.ys].map(y=>y.h)),rows=[];
 const all=[...left.ys.map(b=>({...b,col:0})),...right.ys.map(b=>({...b,col:1}))].sort((a,b)=>a.y-b.y);
 for(const b of all){
  if(!rows.length||b.y-rows.at(-1).y>height*.55)rows.push({y:b.y,boxes:[]});
  rows.at(-1).boxes[b.col]=b;
 }
 // Match successive rows, allowing a missing digit in an incomplete squad.
 const pairs=[];
 for(let i=0;i<rows.length;){
  const a=rows[i++],b=rows[i];
  if(!b||b.y-a.y<height*1.55||b.y-a.y>height*2.8)return null;
  i++;
  if(pairs.length&&a.y-pairs.at(-1).y<height*3.8)return null;
  const players=[];
  for(const col of [0,1])for(const line of [a,b]){
   const bb=line.boxes[col],x=col===0?left.x:right.x;
   const y=bb?.y??line.y;
   const start=Math.max(0,Math.round(x-height*9.45)),end=Math.round(x-height*.95);
   players.push({x:start,y:Math.round(y-height*.88),w:end-start,h:Math.round(height*1.57),kills:readKills(frame,bb),box:bb});
  }
  pairs.push({players,y:a.y,h:height});
 }
 return pairs;
}
export function getSquads(frame){
 const cols=findColumns(components(frame));
 if(cols.length!==4)return null;
 const [a,b,c,d]=cols;
 if(a.x>=frame.width*.5||d.x<frame.width*.65||b.x>frame.width*.65||c.x<frame.width*.5)return null;
 const one=panelRows(a,b,frame),two=panelRows(c,d,frame);
 if(!one||!two||one.length>6||two.length>6||Math.abs(one.length-two.length)>2)return null;
 if(Math.abs(one[0].y-two[0].y)>one[0].h*1.6)return null;
 return [...one,...two].map((s,i)=>({...s,place:i+1}));
}

// Assemble all name crops as a single column. TSV coordinates keep missing
// or stylized names from shifting any other player to a different squad.
export function nameSheet(frame,squads,pass){
 const slots=squads.flatMap(s=>s.players);
 const width=448,height=slots.length*84, pixels=new Uint8ClampedArray(width*height).fill(255);
 const {data,width:fw,height:fh}=frame;
 function value(x,y){
  const idx=(clamp(y,0,fh-1)*fw+clamp(x,0,fw-1))*4;
  return data[idx+1]*.75+data[idx]*.25;
 }
 slots.forEach(({x,y,w,h},i)=>{
  const samples=[];
  for(let a=0;a<w;a++)for(let b=0;b<h;b++)samples.push(value(a+x,b+y));
  samples.sort((a,b)=>a-b);
  const low=samples[Math.floor(samples.length*.36)],hi=samples[Math.floor(samples.length*.975)];
  if(hi-low<40)return;
  const destH=68,destW=pass?394:356;
  for(let v=0;v<destH;v++)for(let u=0;u<destW;u++){
   const px=x+(u+.5)*w/destW-.5,py=y+(v+.5)*h/destH-.5;
   const l=Math.floor(px),t=Math.floor(py),fx=px-l,fy=py-t;
   const b=(1-fy)*((1-fx)*value(l,t)+fx*value(l+1,t))+fy*((1-fx)*value(l,t+1)+fx*value(l+1,t+1));
   const contrast=(b-low)/(hi-low);
   pixels[(i*84+8+v)*width+(width-destW)/2+u]=255*(1-clamp(pass?(contrast-.36)*3.5:(contrast-.13)*1.35,0,1));
  }
 });
 return {pixels,width,height};
}
export function namesFromTSV(text,count){
 const rows=Array.from({length:count},()=>[]);
 for(const line of text.split('\n')){
  const cols=line.split('\t');
  if(cols[0]!=='5'||!cols[11]?.trim())continue;
  const pos=Math.floor((+cols[7]+cols[9]*.5)/84);
  rows[pos]?.push({x:+cols[6],text:cols[11].trim()});
 }
 return rows.map(row=>row.sort((a,b)=>a.x-b.x).map(w=>w.text).join(' '));
}
function nickDistance(a,b){
 const lookalike=['il1','s5','0o','g9','z2','b8'];
 let costs=Array.from({length:b.length+1},(_,j)=>j);
 for(let i=1;i<=a.length;i++){
  const next=[i];
  for(let j=1;j<=b.length;j++){
   const l=a[i-1],r=b[j-1];
   const penalty=l===r?0:lookalike.some(group=>group.includes(l)&&group.includes(r)) ? .32 : 1;
   next.push(Math.min(next[j-1]+1,costs[j]+1,costs[j-1]+penalty));
  }
  costs=next;
 }
 return costs.at(-1);
}
function matchSquad(names,teams){
 const votes=[];
 for(const team of teams){
  const nick=loose(team.nick);
  for(const name of names.flat()){
   if(!name)continue;
   const read=loose(name);
   const exact=norm(team.nick)===norm(name)||norm(team.name)===norm(name);
   if(!exact&&Math.min(read.length,nick.length)<5)continue;
   const distance=exact?0:nickDistance(nick,read);
   const score=exact?1:Math.min(.99,1-distance/Math.max(read.length,nick.length));
   if(score>=.81&&distance<=2)votes.push({team:team.id,score,read:name,exact});
  }
 }
 votes.sort((a,b)=>b.score-a.score);
 const best=votes[0];
 if(!best)return {team:'',reason:'Nick perwakilan tidak ditemukan'};
 if(votes.some(v=>v.team!==best.team&&v.score>best.score-.105))return {team:'',reason:'Beberapa nick mirip'};
 return {team:best.team,read:best.read,reason:best.exact?'':'Nick mirip',suggested:!best.exact};
}
export function assignSquads(squads,readings,teams){
 const results=squads.map(({place,players},s)=>{
  const options=readings.map(read=>read.slice(4*s,4*s+4));
  const names=players.map((_,i)=>options[0]?.[i]||options[1]?.[i]||'—');
  const vote=matchSquad(options,teams);
  const numbers=players.map(p=>p.kills);
  const sum=numbers.every(n=>Number.isInteger(n)&&n>=0&&n<=99)?numbers.reduce((a,b)=>a+b,0):null;
  return {...vote,place,kills:sum!=null&&sum<=99?sum:'',names,numbers,detail:numbers.map(n=>n??'?').join(' + ')};
 });
 const dup=results.filter(r=>r.team&&results.some(o=>o!==r&&o.team===r.team));
 for(const result of dup){result.team='';result.reason='Nick terdeteksi di dua tim';result.suggested=false;}
 return results;
}
