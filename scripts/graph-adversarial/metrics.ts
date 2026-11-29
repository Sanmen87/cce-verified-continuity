import {tuple} from '../graph-quality/model.ts';
import type {Call} from './model.ts';

export interface Prediction {caller:string;expression:string;target:string|null;status:'concrete'|'unknown'|'invalid';reason:string}
export function scoreTargets(gold:Call[],raw:Prediction[]){
 const unique=new Map(raw.map(p=>[tuple(p.caller,p.expression,p.target,p.status),p])),predictions=[...unique.values()];
 const concrete=predictions.filter(p=>p.status!=='unknown');
 const correct=concrete.filter(p=>p.status==='concrete'&&gold.some(g=>g.caller===p.caller&&g.expression===p.expression&&g.target!==null&&g.target===p.target));
 const rows=gold.map(g=>{
  const found=predictions.filter(p=>p.caller===g.caller&&p.expression===g.expression),attempts=found.filter(p=>p.status!=='unknown');
  const resolved=g.target!==null&&attempts.length===1&&attempts[0]!.status==='concrete'&&attempts[0]!.target===g.target;
  return{id:g.id,category:g.category,eligible:g.target!==null,resolved,unsafe:g.target===null&&attempts.length>0,correctUnknown:g.target===null&&!attempts.length&&found.some(p=>p.status==='unknown'),missing:found.length===0,predictions:found};
 });
 const eligible=rows.filter(r=>r.eligible).length,unknown=rows.length-eligible,tp=correct.length,fp=concrete.length-tp,resolved=rows.filter(r=>r.resolved).length,unsafe=rows.filter(r=>r.unsafe).length;
 return{tp,fp,concrete:concrete.length,resolvedPrecision:concrete.length?tp/concrete.length:null,eligible,resolved,fn:eligible-resolved,eligibleRecall:eligible?resolved/eligible:null,expectedUnknown:unknown,unsafeGuesses:unsafe,unsafeGuessRate:unknown?unsafe/unknown:null,correctUnknown:rows.filter(r=>r.correctUnknown).length,missingUnknown:rows.filter(r=>!r.eligible&&r.missing).length,invalidPredictions:predictions.filter(p=>p.status==='invalid').length,duplicatePredictions:raw.length-predictions.length,rows,extra:predictions.filter(p=>!gold.some(g=>g.caller===p.caller&&g.expression===p.expression))};
}
