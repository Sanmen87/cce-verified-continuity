import {evaluate as legacyEvaluate} from '../graph-quality/evaluate.ts';
import {entityRef,lexicalName} from '../graph-quality/model.ts';
import {legacyGold,legacyProject,type Case,type Stage,type StageGold,type Observation} from './model.ts';
import {scoreTargets,type Prediction} from './metrics.ts';
import type {GraphEdge} from '../../packages/core/src/native/contracts.ts';

export function evaluate(c:Case,s:Stage,g:StageGold,o:Observation){
 const old=legacyEvaluate(legacyGold(g),legacyProject(c,s),o),files=new Map(s.files.map(f=>[f.path,f])),chunks=new Map(o.chunks.map(k=>[k.id,k])),nodes=new Map(o.nodes.map(n=>[n.id,n]));
 const ref=(id:string)=>{const k=chunks.get(id),f=k?files.get(k.path):null;return k&&f?entityRef(k.path,lexicalName(k,f),k.definitionStartLine):null;};
 const target=(id:string):Pick<Prediction,'target'|'status'|'reason'>=>{
  const resolved=ref(id),k=chunks.get(id);if(resolved&&k&&['function','method','class'].includes(k.kind))return{target:resolved,status:'concrete',reason:'source-level concrete target'};
  const n=nodes.get(id);if(n?.kind==='unresolved'&&n.path===null&&!k)return{target:null,status:'unknown',reason:'explicit unresolved placeholder'};
  return{target:'[INVALID_TARGET:'+id+']',status:'invalid',reason:'missing, out-of-scope or non-callable target'};
 };
 const expressions=(e:GraphEdge)=>{const values=Array.isArray(e.metadata.expressions)?e.metadata.expressions:[e.metadata.expression];return values.filter((v):v is string=>typeof v==='string'&&v.length>0);};
 const nativePredictions:Prediction[]=[];
 for(const e of o.edges){if(e.relation!=='CALLS'||!(files.has(e.path)||files.has(chunks.get(e.source)?.path??'')))continue;
  const t=target(e.target),names=expressions(e);for(const expression of names.length?names:['[MISSING_EXPRESSION]']){
   const p={caller:ref(e.source)??'[INVALID_SOURCE:'+e.source+']',expression,...t};
   if(t.status==='unknown'&&e.metadata.resolution!=='unresolved'){p.status='invalid';p.reason='placeholder contradicts resolution metadata';}
   nativePredictions.push(p);
  }
 }
 const evidencePredictions:Prediction[]=[],oldRows=new Map(old.claims.rows.map(row=>[row.id,row])),refs=new Map(o.projection.semantic.evidence.map(e=>[e.id,e]));
 const claimRows=[];let outOfScope=0;
 for(const claim of o.projection.semantic.claims){
  const subject=claim.subject.nativeId?chunks.get(claim.subject.nativeId):null,ev=claim.evidenceIds.map(id=>refs.get(id)),span=ev.find(e=>e?.type==='SOURCE_SPAN'),rel=ev.find(e=>e?.type==='STATIC_RELATION');
  const sourceInScope=files.has(subject?.path??'')||span?.type==='SOURCE_SPAN'&&files.has(span.path)||!subject&&claim.subject.kind==='CODE';
  const isCall=claim.predicate==='STATICALLY_REFERENCES'&&(rel?.type==='STATIC_RELATION'&&rel.relation==='CALLS'||claim.literal?.startsWith('CALLS:'));
  if(!sourceInScope||!['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL'].includes(claim.predicate)&&!isCall){outOfScope++;continue;}
  const previous=oldRows.get(claim.id);let explicitUnknown=false;
  if(isCall){
   const parent=rel?.type==='STATIC_RELATION'?o.edges.find(e=>e.relation==='CALLS'&&e.source===rel.source&&e.target===rel.target):undefined;
   const t=target(rel?.type==='STATIC_RELATION'?rel.target:claim.object?.nativeId??'[MISSING_REFERENCE]');
   explicitUnknown=t.status==='unknown'&&Boolean(parent&&parent.metadata.resolution==='unresolved'&&claim.object===null&&previous?.bindingValid&&previous.derivationSupported&&!previous.authorityViolation);
   const names=parent?expressions(parent):[];
   for(const expression of names.length?names:['[UNBOUND_GRAPH_CALL:'+claim.id+']'])evidencePredictions.push({caller:claim.subject.nativeId?ref(claim.subject.nativeId)??'[INVALID_SOURCE:'+claim.subject.nativeId+']':'[MISSING_SUBJECT]',expression,target:t.target,status:explicitUnknown?'unknown':t.status==='unknown'?'invalid':t.status,reason:parent?t.reason:'graph claim has no matching Native parent; cannot map expression'});
  }
  const supported=Boolean(previous?.bindingValid&&previous.derivationSupported&&previous.semantic==='SUPPORTED'&&!previous.authorityViolation);
  claimRows.push({id:claim.id,unit:previous?.unit??JSON.stringify([claim.predicate,claim.subject.label,claim.literal]),predicate:claim.predicate,explicitUnknown,supported,invalidBinding:!previous?.bindingValid,invalidDerivation:!previous?.derivationSupported,authorityViolation:Boolean(previous?.authorityViolation),semantic:previous?.semantic??'UNSUPPORTED',reason:previous?.reason??'In-scope claim cannot be matched to a valid source subject'});
 }
 const groups=new Map<string,typeof claimRows>();for(const row of claimRows)groups.set(row.unit,[...groups.get(row.unit)??[],row]);
 const concrete=[...groups.values()].filter(rows=>rows.some(r=>!r.explicitUnknown)),supported=concrete.filter(rows=>rows.every(r=>r.supported)).length;
 return{projectId:c.id,stageId:s.id,language:c.language,native:scoreTargets(g.calls,nativePredictions),evidenceGraph:scoreTargets(g.calls,evidencePredictions),
  entities:old.entities,entitiesByKind:old.entitiesByKind,entityRangeMismatches:old.entityRangeMismatches,syntaxCalls:old.syntaxCalls,
  claims:{concrete:concrete.length,supported,unsupported:concrete.length-supported,supportPrecision:concrete.length?supported/concrete.length:null,explicitUnknown:claimRows.filter(r=>r.explicitUnknown).length,duplicateSemanticClaims:claimRows.length-groups.size,outOfScope,authorityViolations:claimRows.filter(r=>r.authorityViolation).length,rows:claimRows},producer:o.producer,extractorVersions:old.extractorVersions};
}
