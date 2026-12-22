import {validateRows,valid} from './score.mjs';

// A match has a number even if some squads did not play. Never target a
// previously saved round unless the user explicitly picks it for completion.
export function nextMatch(results,after=0){
 const taken=new Set(results.map(r=>Number(r.match)));
 const last=Math.max(0,...taken,Number(after));
 if(last<999)return last+1;
 for(let n=1;n<=999;n++)if(!taken.has(n)&&n!==after)return n;
 return null;
}
export function matchPlan(start,count,separate,results){
 if(!valid(start,1,999))return [];
 const plan=[],taken=new Set(results.map(r=>+r.match));
 let n=+start;
 for(let i=0;i<count;i++){
  if(i&&separate){
   do{n++;}while(taken.has(n));
  }
  if(n>999)return [];
  plan.push(n);
 }
 return plan;
}
export function savedForMatch(results,match){
 return results.filter(r=>r.match===+match);
}
export function pendingScan(rows,results,match){
 const saved=savedForMatch(results,match);
 return rows.filter(r=>!saved.some(x=>x.hash&&x.hash===r.hash&&
   (x.team===r.team||(+r.place===x.place&&(!r.team||r.suggested)))));
}
export function commitMatch(state,teams,draft,newId){
 const {match,mode,editId}=draft;
 const previous=editId?state.results.filter(r=>r.id!==editId):state.results;
 if(editId&&!state.results.some(r=>r.id===editId&&r.match===match))throw Error('Hasil yang ingin diedit sudah berubah. Buka lagi Riwayat.');
 const rows=mode==='manual'?draft.rows.filter(r=>r.place!==''||r.kills!==''):draft.rows;
 if(!rows.length)throw Error('Isi minimal satu tim dengan placement dan kill.');
 const error=validateRows(rows,teams,previous,match);
 if(error)throw Error(error);
 const saved=rows.map(r=>({id:editId||newId(),team:r.team,match:+match,place:+r.place,kills:+r.kills,hash:r.hash||''}));
 const results=previous.concat(saved);
 const next=mode==='edit'?state.match:(draft.next??nextMatch(results));
 if(mode!=='edit'&&next!=null&&savedForMatch(results,next).length)throw Error('Nomor match berikutnya sudah terisi. Periksa urutan gambar.');
 return {...state,results,match:next??match};
}
