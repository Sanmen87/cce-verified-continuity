import type {scoreTargets} from '../graph-adversarial/metrics.ts';
import type {evaluate} from './evaluate.ts';
export type Targets=ReturnType<typeof scoreTargets>;
export type Result=ReturnType<typeof evaluate>;
const sum=(n:number[])=>n.reduce((a,b)=>a+b,0);
export function targets(list:Targets[]){
 const fields=['tp','fp','concrete','eligible','resolved','fn','expectedUnknown','unsafeGuesses','correctUnknown','missingUnknown','invalidPredictions','duplicatePredictions'] as const;
 const counts=Object.fromEntries(fields.map(k=>[k,sum(list.map(r=>r[k]))])) as Record<typeof fields[number],number>;
 return{...counts,resolvedPrecision:counts.concrete?counts.tp/counts.concrete:null,eligibleRecall:counts.eligible?counts.resolved/counts.eligible:null,unsafeGuessRate:counts.expectedUnknown?counts.unsafeGuesses/counts.expectedUnknown:null,extraPredictions:sum(list.map(r=>r.extra.length))};
}
export function facts(list:Result[]){
 const metric=(key:'entities'|'syntaxCalls')=>{const tp=sum(list.map(r=>r[key].tp)),fp=sum(list.map(r=>r[key].fp)),fn=sum(list.map(r=>r[key].fn));return{tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null};};
 const concrete=sum(list.map(r=>r.claims.concrete)),supported=sum(list.map(r=>r.claims.supported));
 return{entities:metric('entities'),syntaxCalls:metric('syntaxCalls'),claims:{concrete,supported,unsupported:concrete-supported,supportPrecision:concrete?supported/concrete:null,explicitUnknown:sum(list.map(r=>r.claims.explicitUnknown)),duplicateSemanticClaims:sum(list.map(r=>r.claims.duplicateSemanticClaims)),outOfScope:sum(list.map(r=>r.claims.outOfScope)),authorityViolations:sum(list.map(r=>r.claims.authorityViolations)),byPredicate:['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL','STATICALLY_REFERENCES'].map(predicate=>{
  const units=list.flatMap(r=>{const map=new Map<string,Result['claims']['rows']>();for(const row of r.claims.rows.filter(row=>row.predicate===predicate))map.set(row.unit,[...map.get(row.unit)??[],row]);return[...map.values()];});const attempted=units.filter(rows=>rows.some(r=>!r.explicitUnknown)),good=attempted.filter(rows=>rows.every(r=>r.supported)).length;return{predicate,concrete:attempted.length,supported:good,unsupported:attempted.length-good,explicitUnknown:units.length-attempted.length,supportPrecision:attempted.length?good/attempted.length:null};
 })}};
}
