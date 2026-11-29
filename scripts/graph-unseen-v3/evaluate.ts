import {evaluate as frozenEvaluate} from '../graph-adversarial/evaluate.ts';
import type {Case,Stage,StageGold,Observation} from '../graph-adversarial/model.ts';
import {tuple} from '../graph-quality/model.ts';

/** Version 2 of diagnostics only: unresolved expressions do not all collapse to target=null. */
export function evaluate(c:Case,s:Stage,g:StageGold,o:Observation){
 const r=frozenEvaluate(c,s,g,o),claims=new Map(o.projection.semantic.claims.map(c=>[c.id,c])),refs=new Map(o.projection.semantic.evidence.map(e=>[e.id,e])),nodes=new Map(o.nodes.map(n=>[n.id,n]));
 const rows=r.claims.rows.map(row=>{
  if(!row.explicitUnknown)return row;
  const claim=claims.get(row.id)!,relation=claim.evidenceIds.map(id=>refs.get(id)).find(e=>e?.type==='STATIC_RELATION');
  const expression=relation?.type==='STATIC_RELATION'?nodes.get(relation.target)?.name:null;
  if(typeof expression!=='string')throw Error('Accepted UNKNOWN lacks an unresolved expression');
  return{...row,unit:tuple('STATICALLY_REFERENCES','CALLS',claim.subject.label,{unresolvedExpression:expression})};
 });
 const groups=new Map<string,typeof rows>();for(const row of rows)groups.set(row.unit,[...groups.get(row.unit)??[],row]);
 const concrete=[...groups.values()].filter(rows=>rows.some(r=>!r.explicitUnknown)),supported=concrete.filter(rows=>rows.every(r=>r.supported)).length;
 return{...r,evaluatorVersion:'unseen-v3-diagnostic-v2',claims:{...r.claims,concrete:concrete.length,supported,unsupported:concrete.length-supported,supportPrecision:concrete.length?supported/concrete.length:null,duplicateSemanticClaims:rows.length-groups.size,rows}};
}
