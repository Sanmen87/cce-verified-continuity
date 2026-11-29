import type {Claim,SearchResult} from '../../packages/core/src/evidence/contracts.ts';
import type {Observation} from './model.ts';
export function scoreTransition(previous:Observation,current:Observation,before:SearchResult[],after:SearchResult[],history:{claimId:string;versions:{claim:Claim}[]}[]){
 const allowed=new Set(Object.keys(previous.sources)),refs=new Map(previous.projection.semantic.evidence.map(e=>[e.id,e]));
 const claims=previous.projection.semantic.claims.filter(c=>['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL'].includes(c.predicate)||c.literal?.startsWith('CALLS:')).filter(c=>c.evidenceIds.some(id=>{const e=refs.get(id);return e?.type==='SOURCE_SPAN'&&allowed.has(e.path);}));
 const delivered=new Map(before.flatMap(p=>p.claims).map(c=>[c.id,c]));
 const rows=claims.map(c=>{
  const ev=c.evidenceIds.flatMap(id=>refs.get(id)?[refs.get(id)!]:[]),spans=ev.filter(e=>e.type==='SOURCE_SPAN');
  const missing=spans.some(e=>!current.sources[e.path]),changed=spans.some(e=>current.sources[e.path]?.sha256!==e.sha256)||ev.some(e=>e.type==='STATIC_RELATION'&&e.sourceSnapshot!==current.projection.semantic.sourceSnapshot);
  const expected=missing?'MISSING':changed?'STALE':'CURRENT',actual=delivered.get(c.id)?.freshness??'NOT_DELIVERED';
  return{claimId:c.id,predicate:c.predicate,expected,actual,pass:expected===actual,historicalRetained:history.some(h=>h.claimId===c.id&&h.versions.some(v=>v.claim.id===c.id))};
 });
 const afterClaims=after.flatMap(p=>p.claims),badCurrent=afterClaims.filter(c=>c.freshness!=='CURRENT').map(c=>({id:c.id,freshness:c.freshness}));
 return{checks:rows.length,passed:rows.filter(r=>r.pass).length,failed:rows.filter(r=>!r.pass).length,historyMissing:rows.filter(r=>!r.historicalRetained).length,afterNotCurrent:badCurrent,afterQueryComplete:after.length>0&&after.every(p=>p.status==='AVAILABLE')&&!after.at(-1)!.truncated,beforeSnapshotReportedStale:before.length>0&&before.every(p=>p.sourceSnapshotCurrent===false),rows};
}
