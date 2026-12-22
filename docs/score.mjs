export const points = [0,12,9,8,7,6,5,4,3,2,1,0,0];
export const norm = x => String(x??'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export const loose = x => norm(x).replace(/[^\p{L}\p{N}]/gu,'');
export const valid = (x,min,max)=> /^\d{1,3}$/.test(String(x)) && +x>=min && +x<=max;
export function rosterIssues(teams){
 const used=teams.filter(t=>norm(t.nick)||norm(t.name)), bad=[];
 if(used.length>12) return [{message:'Satu match menampung maksimal 12 tim.'}];
 for(const t of used){
  for(const field of ['name','nick']){
   const label=field==='nick'?'Nick perwakilan':'Nama tim', s=norm(t[field]);
   const msg=!s?'belum diisi':s.length>64?'terlalu panjang':used.some(u=>u.id!==t.id&&norm(u[field])===s)?'sudah dipakai tim lain':'';
   if(msg)bad.push({id:t.id,field,message:label+' di baris '+(teams.indexOf(t)+1)+' '+msg+'.'});
  }
 }
 return bad;
}
export function validateRows(draft,teams,results,match){
 if(!valid(match,1,999))return 'Pilih nomor match antara 1 dan 999.';
 if(!draft.length)return 'Tambahkan minimal satu hasil tim.';
 const seen=results.filter(r=>r.match===+match);
 for(const [i,row] of draft.entries()){
  const team=teams.find(t=>t.id===row.team);
  if(!team||!norm(team.name)||!norm(team.nick))return 'Pilih tim di baris '+(i+1)+'.';
  if(!valid(row.place,1,12))return 'Isi placement '+team.name+' dengan angka 1 sampai 12.';
  if(!valid(row.kills,0,99))return 'Isi total kill tim '+team.name+' dengan angka bulat 0 sampai 99.';
  if(seen.some(r=>r.team===row.team))return team.name+' sudah tercatat di Match '+match+'. Periksa baris lain atau buka Riwayat.';
  if(seen.some(r=>+r.place===+row.place))return 'Posisi #'+row.place+' sudah terisi di Match '+match+'. Setiap posisi hanya boleh diisi satu tim.';
  seen.push(row);
 }
 return '';
}
export function leaderboard(teams,results){
 const latest=Math.max(0,...results.map(r=>r.match));
 const scores=teams.map(t=>{
  const rows=results.filter(r=>r.team===t.id), kills=rows.reduce((n,r)=>n+r.kills,0), pp=rows.reduce((n,r)=>n+points[r.place],0);
  return {...t,matches:rows.length,booyah:rows.filter(r=>r.place===1).length,kills,pp,total:pp+kills,last:rows.find(r=>r.match===latest)?.place??13};
 }).filter(t=>t.matches);
 const compare=(a,b)=>b.total-a.total||b.booyah-a.booyah||b.kills-a.kills||a.last-b.last;
 scores.sort((a,b)=>compare(a,b)||a.name.localeCompare(b.name));
 scores.forEach((t,i)=>t.rank=i>0&&!compare(t,scores[i-1])?scores[i-1].rank:i+1);
 return scores;
}
export function parseImport(s){
 const lines=s.trim().split(/\r?\n/).filter(x=>x.trim());
 if(!lines.length)throw Error('Isi daftar tim terlebih dahulu.');
 return lines.map((line,i)=>{
  const numbered=line.trim().match(/^(?:#\s*)?(\d{1,2})\s*(?:[.):\-]+\s*|$)/);
  const slot=numbered?+numbered[1]:null;
  if(numbered)line=line.trim().slice(numbered[0].length).trim();
  if(numbered&&!line)return null;
  if(numbered&&!valid(slot,1,12))throw Error('Nomor tim harus antara 1 dan 12.');
  if(line.includes('//')){
   const split=line.indexOf('//');
   const name=line.slice(0,split).trim(),nick=line.slice(split+2).trim().replace(/\s+\(\s*hitung poin(?:nya)?\s*\)\s*$/i,'').trim();
   if(!name&&!nick)return null;
   if(!norm(name)||!norm(nick)||name.length>64||nick.length>64)throw Error('Periksa baris '+(i+1)+'. Isi nama tim // nick perwakilan.');
   return {name,nick,...(slot?{slot}:{})};
  }
  const delimiter=['\t','|',';',','].find(c=>line.includes(c));
  const fields=[];let quoted=false,word='';
  for(let j=0;j<line.length;j++){
   if(line[j]==='"'){
    if(quoted&&line[j+1]==='"'){word+='"';j++;}else quoted=!quoted;
   }else if(line[j]===delimiter&&!quoted){fields.push(word.trim());word='';}else word+=line[j];
  }
  fields.push(word.trim());
  if(!i && /^(nama )?(tim|team)$/i.test(fields[0])&&/nick/i.test(fields[1]))return null;
  if(quoted||fields.length!==2||fields.some(x=>!norm(x)||x.length>64))throw Error('Periksa baris '+(i+1)+'. Gunakan Nama tim | Nick perwakilan (maks. 64 karakter per kolom).');
  return {name:fields[0],nick:fields[1],...(slot?{slot}:{})};
 }).filter(Boolean);
}
export function toCSV(rows){
 const safe=v=>'"'+String(v).replace(/^\s*[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
 return '\ufeff'+[['Peringkat','Nama Tim','Nick Perwakilan','Match','Booyah','Kill','Poin Placement','Total Poin'],...rows.map(t=>[t.rank,t.name,t.nick,t.matches,t.booyah,t.kills,t.pp,t.total])].map(row=>row.map(safe).join(',')).join('\r\n');
}
export function fillSlots(original,entries,id){
 if(!entries.length)throw Error('Isi minimal satu nama tim dan nick perwakilan.');
 const teams=original.map(t=>({...t}));
 const empty=()=>({name:'',nick:'',id:id()});
 for(const item of entries){
  const {name,nick,slot}=item;
  const found=teams.findIndex(t=>norm(t.name)===norm(name)&&norm(t.nick)===norm(nick));
  if(found>=0&&(!slot||slot===found+1))continue;
  const free=teams.findIndex(t=>!norm(t.name)&&!norm(t.nick));
  const i=slot?slot-1:free>=0?free:teams.length;
  if(i>=12)throw Error('Maksimal 12 tim per match.');
  while(teams.length<=i)teams.push(empty());
  if(norm(teams[i].name)||norm(teams[i].nick))throw Error('Nomor '+(i+1)+' sudah terisi. Cek daftar tim dulu.');
  teams[i]={name,nick,id:teams[i].id};
 }
 const issues=rosterIssues(teams);
 if(issues.length)throw Error(issues[0].message);
 return teams;
}
export function sortedDraft(rows){
 const scored=r=>valid(r.place,1,12)&&valid(r.kills,0,99);
 const tally=r=>scored(r)?points[+r.place]+ +r.kills:-1;
 return rows.slice().sort((a,b)=>tally(b)-tally(a)||Number(+b.place===1)-Number(+a.place===1)||+b.kills- +a.kills||+a.place- +b.place);
}
