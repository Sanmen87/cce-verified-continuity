import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {sha256} from '../../packages/core/src/workspace.ts';
import {load,reviewReady} from './validate.ts';
import {evaluate} from './evaluate.ts';
import {scoreTargets} from './metrics.ts';
import {scoreTransition} from './temporal.ts';
import {CLASSES,type Observation} from './model.ts';
import type {Claim,SearchResult} from '../../packages/core/src/evidence/contracts.ts';
type Result=ReturnType<typeof evaluate>;
type Targets=ReturnType<typeof scoreTargets>;
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const sum=(n:number[])=>n.reduce((a,b)=>a+b,0),mean=(n:(number|null)[])=>{const a=n.filter((v):v is number=>v!==null);return a.length?sum(a)/a.length:null;};
function targets(r:Targets[]){
 const concrete=sum(r.map(r=>r.concrete)),tp=sum(r.map(r=>r.tp)),eligible=sum(r.map(r=>r.eligible)),resolved=sum(r.map(r=>r.resolved)),expectedUnknown=sum(r.map(r=>r.expectedUnknown)),unsafeGuesses=sum(r.map(r=>r.unsafeGuesses));
 return{tp,fp:concrete-tp,concrete,resolvedPrecision:concrete?tp/concrete:null,eligible,resolved,fn:eligible-resolved,eligibleRecall:eligible?resolved/eligible:null,expectedUnknown,unsafeGuesses,unsafeGuessRate:expectedUnknown?unsafeGuesses/expectedUnknown:null,correctUnknown:sum(r.map(r=>r.correctUnknown)),missingUnknown:sum(r.map(r=>r.missingUnknown)),invalidPredictions:sum(r.map(r=>r.invalidPredictions)),duplicatePredictions:sum(r.map(r=>r.duplicatePredictions))};
}
function aggregate(r:Result[]){
 const concrete=sum(r.map(r=>r.claims.concrete)),supported=sum(r.map(r=>r.claims.supported));
 const byPredicate=['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL','STATICALLY_REFERENCES'].map(predicate=>{
  const units=r.flatMap(result=>{const groups=new Map<string,Result['claims']['rows']>();for(const row of result.claims.rows.filter(row=>row.predicate===predicate))groups.set(row.unit,[...groups.get(row.unit)??[],row]);return[...groups.values()];});
  const attempted=units.filter(rows=>rows.some(row=>!row.explicitUnknown)),ok=attempted.filter(rows=>rows.every(row=>row.supported)).length;return{predicate,concrete:attempted.length,supported:ok,unsupported:attempted.length-ok,explicitUnknown:units.length-attempted.length,supportPrecision:attempted.length?ok/attempted.length:null};
 });
 return{states:r.length,native:targets(r.map(r=>r.native)),evidenceGraph:targets(r.map(r=>r.evidenceGraph)),claims:{concrete,supported,unsupported:concrete-supported,supportPrecision:concrete?supported/concrete:null,explicitUnknown:sum(r.map(r=>r.claims.explicitUnknown)),authorityViolations:sum(r.map(r=>r.claims.authorityViolations)),outOfScope:sum(r.map(r=>r.claims.outOfScope)),duplicateSemanticClaims:sum(r.map(r=>r.claims.duplicateSemanticClaims)),byPredicate},entities:{tp:sum(r.map(r=>r.entities.tp)),fp:sum(r.map(r=>r.entities.fp)),fn:sum(r.map(r=>r.entities.fn))},syntaxCalls:{tp:sum(r.map(r=>r.syntaxCalls.tp)),fp:sum(r.map(r=>r.syntaxCalls.fp)),fn:sum(r.map(r=>r.syntaxCalls.fn))}};
}
const data=await load();reviewReady(data.manifest,data.review,data.corpusDigest);
const {root}=await read<{root:string}>('.bench/graph-adversarial-latest.json'),freeze=await read<{commit:string;hashes:Record<string,string>;environment:unknown;at:string}>(root+'/freeze.json');
for(const [f,h]of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(f)),h,'Frozen input changed: '+f);
const queue=await read<{status:string;attempts:{project:string;status:string}[]}>(root+'/queue.json');assert.ok(['FINISHED','FINISHED_WITH_ERRORS'].includes(queue.status));
const projects=[],all:Result[]=[],temporal:ReturnType<typeof scoreTransition>[]=[],artifacts:Record<string,string>={},byCategory=Object.fromEntries(CLASSES.map(k=>[k,{native:[] as Targets[],evidenceGraph:[] as Targets[]}])) as Record<typeof CLASSES[number],{native:Targets[];evidenceGraph:Targets[]}>;
for(const c of data.cases){
 const stages=[];let previous:Observation|null=null;
 for(const s of c.stages){
  const where=root+'/'+c.spec.id+'/'+s.stage.id,execution=await read<{status:string;elapsedMs:number}>(where+'/execution.json').catch(()=>null);
  if(execution?.status!=='COMPLETED'){stages.push({stageId:s.stage.id,status:'NOT_COMPLETED'});continue;}
  const o=await read<Observation>(where+'/observation.json'),r=evaluate(c.spec,s.stage,s.gold,o);all.push(r);
  for(const category of CLASSES)for(const arm of ['native','evidenceGraph'] as const){const rows=r[arm].rows.filter(row=>row.category===category);byCategory[category][arm].push(scoreTargets(s.gold.calls.filter(call=>call.category===category),rows.flatMap(row=>row.predictions)));}
  const before=await read<{pages:SearchResult[]|null}>(where+'/before-query.json'),after=await read<{pages:SearchResult[]}>(where+'/after-query.json'),history=await read<{claimId:string;versions:{claim:Claim}[]}[]>(where+'/history.json');
  const transition=previous&&before.pages?scoreTransition(previous,o,before.pages,after.pages,history):null;if(transition)temporal.push(transition);
  stages.push({status:'COMPLETED',elapsedMs:execution.elapsedMs,result:r,transition});previous=o;
  for(const f of ['observation.json','before-query.json','after-query.json','history.json','execution.json'])artifacts[c.spec.id+'/'+s.stage.id+'/'+f]=sha256(await fs.readFile(where+'/'+f));
 }projects.push({projectId:c.spec.id,stages});
}
const micro=aggregate(all),byLanguage=Object.fromEntries(['python','typescript'].map(l=>[l,aggregate(all.filter(r=>r.language===l))])),thresholds=data.manifest.thresholds;
function quality(r:ReturnType<typeof aggregate>){return['native','evidenceGraph'].every(k=>{const m=r[k as 'native'|'evidenceGraph'];return m.resolvedPrecision!==null&&m.resolvedPrecision>=thresholds.resolvedPrecision&&m.eligibleRecall!==null&&m.eligibleRecall>=thresholds.eligibleRecall&&m.unsafeGuesses===0;})&&r.claims.supportPrecision!==null&&r.claims.supportPrecision>=thresholds.claimSupportPrecision&&r.claims.authorityViolations===0;}
const temporalSummary={transitions:temporal.length,checks:sum(temporal.map(t=>t.checks)),passed:sum(temporal.map(t=>t.passed)),failed:sum(temporal.map(t=>t.failed)),historyMissing:sum(temporal.map(t=>t.historyMissing)),afterNotCurrent:sum(temporal.map(t=>t.afterNotCurrent.length)),complete:temporal.every(t=>t.afterQueryComplete&&t.beforeSnapshotReportedStale)};
const complete=queue.status==='FINISHED'&&all.length===data.cases.flatMap(c=>c.stages).length;
const result={schemaVersion:2,date:'2026-11-28',status:complete?'COMPLETED':'INCOMPLETE',qualityGate:complete&&quality(micro)&&Object.values(byLanguage).every(quality)&&temporalSummary.failed===0&&temporalSummary.historyMissing===0&&temporalSummary.afterNotCurrent===0&&temporalSummary.complete?'PASS':'FAIL',evaluationKind:'adversarial-heldout-first-observation',nowSpent:true,commit:freeze.commit,corpusDigest:data.corpusDigest,review:data.review,thresholds,environment:freeze.environment,inputHashes:freeze.hashes,localArtifactHashes:{'freeze.json':sha256(await fs.readFile(root+'/freeze.json')),...artifacts},attempts:queue.attempts,modelRequests:0,fallback:'NOT_IMPLEMENTED',
 micro,byLanguage,byCategory:Object.fromEntries(CLASSES.map(c=>[c,{native:targets(byCategory[c].native),evidenceGraph:targets(byCategory[c].evidenceGraph),unattributedExtras:'See micro/project extra arrays; these cannot be assigned to a gold category'}])),
 macroByProject:{nativePrecision:mean(data.cases.map(c=>targets(all.filter(r=>r.projectId===c.spec.id).map(r=>r.native)).resolvedPrecision)),nativeRecall:mean(data.cases.map(c=>targets(all.filter(r=>r.projectId===c.spec.id).map(r=>r.native)).eligibleRecall))},temporal:temporalSummary,projects,
 limitations:['Authored adversarial corpus, separate blind agent review of same model family; no external human review','Repeated temporal states are correlated; no population or confidence-interval claim','Claim scope limited to declarations/syntax/CALLS; other relations out of scope','No LLM, runtime execution, coding acceptance or fallback comparison; no fixes made after observing baseline']};
const text=JSON.stringify(result,null,2)+'\n';assert.ok(!/[A-Za-z]:[\\/]|Users[\\/]|Bearer /.test(text),'Private path/secret in export');
const output=process.argv[2]??'evaluation/graph-adversarial/results.json';await fs.writeFile(output,text,{flag:'wx'});console.log(JSON.stringify({output,status:result.status,gate:result.qualityGate,micro,temporal:temporalSummary},null,2));
