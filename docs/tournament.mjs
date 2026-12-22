import {valid, rosterIssues, validateRows} from './score.mjs';
import {nextMatch, savedForMatch} from './matches.mjs';

// Replace a complete match in one operation, so swapping two places is valid.
export function reviseRound(state, draft, roster) {
  const before = savedForMatch(state.results, draft.match);
  const ids = new Set(draft.rows.map(r => r.id));
  if (!before.length || before.length !== draft.rows.length || before.some(r => !ids.has(r.id))) {
    throw Error('Data match berubah. Buka ulang Riwayat untuk melanjutkan.');
  }
  const error = validateRows(draft.rows, roster, [], draft.match);
  if (error) throw Error(error);
  const changed = new Map(draft.rows.map(r => [r.id, r]));
  return {...state,results:state.results.map(r => {
    const edit = changed.get(r.id);
    return edit ? {...r,team:edit.team,place:+edit.place,kills:+edit.kills} : r;
  })};
}

export function backup(state) {
  if (rosterIssues(state.teams).length) throw Error('Lengkapi daftar tim sebelum membuat cadangan.');
  return JSON.stringify({
    format:'ffschool-hanggar-1', match:state.match,
    teams:state.teams.map(({id,name,nick})=>({id,name,nick})),
    results:state.results.map(({id,team,match,place,kills,hash})=>({id,team,match,place,kills,hash}))
  });
}

export function readTournament(s, fromFile = false) {
  const bad = () => {throw Error('Cadangan tidak valid. Pilih file JSON hasil unduhan dari FFSCHOOL.');};
  if (!s || (fromFile && s.format!=='ffschool-hanggar-1') ||
      !Array.isArray(s.teams) || !Array.isArray(s.results) || !Number.isInteger(s.match) ||
      !valid(s.match,1,999) || !s.teams.length || s.teams.length>12 || s.results.length>11988) bad();
  const ids=new Set();
  const readId=id=>{
    if(typeof id!=='string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id)) bad();
    ids.add(id);
    return id;
  };
  const teams=s.teams.map(t=>{
    if(!t || [t.name,t.nick].some(x=>typeof x!=='string' || x.length>64)) bad();
    return {id:readId(t.id),name:t.name,nick:t.nick};
  });
  // Incomplete roster inputs are allowed locally while typing.
  if(fromFile && rosterIssues(teams).length) bad();
  const byMatch = new Map();
  const results=s.results.map(r=>{
    if(!r || ![r.match,r.place,r.kills].every(Number.isInteger) ||
       (r.hash && !/^[a-f0-9]{64}$/.test(String(r.hash)))) bad();
    const saved=byMatch.get(r.match)||[];
    if(validateRows([r],teams,saved,r.match))bad();
    const row={id:readId(r.id),team:r.team,place:r.place,kills:r.kills,match:r.match,hash:r.hash||''};
    saved.push(row);
    byMatch.set(row.match,saved);
    return row;
  });
  const match=byMatch.has(s.match)?nextMatch(results)??s.match:s.match;
  return {match,teams,results};
}
