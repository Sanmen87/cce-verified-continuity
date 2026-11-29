import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {sha256} from '../../packages/core/src/workspace.ts';
import {scoreTargets} from '../graph-adversarial/metrics.ts';
import {scoreTransition} from '../graph-adversarial/temporal.ts';
import {tuple} from '../graph-quality/model.ts';
import type {Observation} from '../graph-adversarial/model.ts';
import type {Claim,SearchResult} from '../../packages/core/src/evidence/contracts.ts';
import {auditedData,GROUPS,POINTER,PREVIOUS} from './shared.ts';
import {evaluate} from '../graph-unseen-v3/evaluate.ts';
import {targets,facts,type Targets,type Result} from '../graph-unseen-v3/summaries.ts';
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const data=await auditedData();const {root}=await read<{root:string}>(POINTER),freeze=await read<{commit:string;hashes:Record<string,string>;environment:unknown;runtimePin:unknown}>(root+'/freeze.json');
for(const [f,h]of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(f)),h,'Frozen input changed: '+f);
const queue=await read<{status:string;attempts:unknown[]}>(root+'/queue.json');assert.ok(['FINISHED','FINISHED_WITH_ERRORS'].includes(queue.status));
const all:Result[]=[],projects=[],temporal:ReturnType<typeof scoreTransition>[]=[],artifacts:Record<string,string>={};
const pools:{projectId:string;language:string;group:string;native:Targets;evidenceGraph:Targets}[]=[],novelEntities:{projectId:string;stageId:string;entityId:string;delivered:boolean}[]=[];
let missingStages=0;
for(const c of data.cases){const stages=[];let previous:Observation|null=null;
 for(const s of c.stages){const where=root+'/'+c.spec.id+'/'+s.stage.id,execution=await read<{status:string;elapsedMs:number}>(where+'/execution.json').catch(()=>null);
  let r:Result|null=null,o:Observation|null=null,transition:ReturnType<typeof scoreTransition>|null=null;
  if(execution?.status==='COMPLETED'){
   o=await read<Observation>(where+'/observation.json');r=evaluate(c.spec,s.stage,s.gold,o);all.push(r);
   const before=await read<{pages:SearchResult[]|null}>(where+'/before-query.json'),after=await read<{pages:SearchResult[]}>(where+'/after-query.json'),history=await read<{claimId:string;versions:{claim:Claim}[]}[]>(where+'/history.json');if(previous&&before.pages){transition=scoreTransition(previous,o,before.pages,after.pages,history);temporal.push(transition);}
   for(const f of ['observation.json','before-query.json','after-query.json','history.json','execution.json'])artifacts[c.spec.id+'/'+s.stage.id+'/'+f]=sha256(await fs.readFile(where+'/'+f));
  }else missingStages++;
  const native=r?.native??scoreTargets(s.gold.calls,[]),evidenceGraph=r?.evidenceGraph??scoreTargets(s.gold.calls,[]);pools.push({projectId:c.spec.id,language:c.spec.language,group:'all',native,evidenceGraph});
  for(const group of GROUPS){const ids=new Set(data.coverage.calls.filter(row=>row.projectId===c.spec.id&&row.stageId===s.stage.id&&row.group===group).map(row=>row.callId)),gold=s.gold.calls.filter(g=>ids.has(g.id));pools.push({projectId:c.spec.id,language:c.spec.language,group,native:scoreTargets(gold,native.rows.filter(row=>ids.has(row.id)).flatMap(row=>row.predictions)),evidenceGraph:scoreTargets(gold,evidenceGraph.rows.filter(row=>ids.has(row.id)).flatMap(row=>row.predictions))});}
  for(const tag of data.coverage.novelEntities.filter(tag=>tag.projectId===c.spec.id&&tag.stageId===s.stage.id)){const e=s.gold.entities.find(e=>e.id===tag.entityId)!;novelEntities.push({...tag,delivered:Boolean(r&&!r.entities.missing.includes(tuple(e.id,e.kind,e.endLine)))});}
  stages.push({stageId:s.stage.id,status:r?'COMPLETED':'NOT_COMPLETED',elapsedMs:execution?.elapsedMs??null,result:r,missingStageTargets:r?null:{native,evidenceGraph},transition});previous=o;
 }projects.push({projectId:c.spec.id,language:c.spec.language,stages});
}
const summarize=(p:typeof pools)=>({native:targets(p.map(p=>p.native)),evidenceGraph:targets(p.map(p=>p.evidenceGraph))});
const micro={...summarize(pools.filter(p=>p.group==='all')),...facts(all)},byLanguage=Object.fromEntries(['python','typescript'].map(language=>[language,{...summarize(pools.filter(p=>p.group==='all'&&p.language===language)),...facts(all.filter(r=>r.language===language))}])),byGroup=Object.fromEntries(GROUPS.map(group=>[group,summarize(pools.filter(p=>p.group===group))]));
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0),temporalSummary={expectedTransitions:data.cases.reduce((n,c)=>n+c.stages.length-1,0),transitions:temporal.length,checks:sum(temporal.map(t=>t.checks)),passed:sum(temporal.map(t=>t.passed)),failed:sum(temporal.map(t=>t.failed)),historyMissing:sum(temporal.map(t=>t.historyMissing)),afterNotCurrent:sum(temporal.map(t=>t.afterNotCurrent.length)),complete:temporal.every(t=>t.afterQueryComplete&&t.beforeSnapshotReportedStale)};
const t=data.manifest.thresholds,quality=(r:typeof micro)=>['native','evidenceGraph'].every(arm=>{const m=r[arm as 'native'|'evidenceGraph'];return m.resolvedPrecision!==null&&m.resolvedPrecision>=t.resolvedPrecision&&m.eligibleRecall!==null&&m.eligibleRecall>=t.eligibleRecall&&m.unsafeGuesses===0;})&&r.claims.supportPrecision!==null&&r.claims.supportPrecision>=t.claimSupportPrecision&&r.claims.authorityViolations===0;
const complete=queue.status==='FINISHED'&&missingStages===0,gate=complete&&quality(micro)&&Object.values(byLanguage).every(quality)&&temporalSummary.transitions===temporalSummary.expectedTransitions&&temporalSummary.failed===0&&temporalSummary.historyMissing===0&&temporalSummary.afterNotCurrent===0&&temporalSummary.complete;
const result={schemaVersion:3,date:'2026-11-29',status:complete?'COMPLETED':'INCOMPLETE',qualityGate:gate?'PASS':'FAIL',semanticRegressionGate:complete&&micro.native.fp===0&&micro.evidenceGraph.fp===0&&micro.native.tp>=(PREVIOUS?27:23)&&micro.evidenceGraph.tp>=(PREVIOUS?27:23)&&micro.entities.fn===0&&micro.entities.fp===0&&micro.claims.supportPrecision===1&&temporalSummary.failed===0&&temporalSummary.historyMissing===0&&temporalSummary.afterNotCurrent===0&&temporalSummary.transitions===temporalSummary.expectedTransitions&&temporalSummary.complete?'PASS':'FAIL',evaluationKind:'corrected-on-spent-regression',nowSpent:true,runtimePin:freeze.runtimePin,commit:freeze.commit,corpusDigest:data.corpusDigest,review:data.review,historical:data.historical,newHeldout:false,promotion:false,algorithm:'scoped-resolver-v5',milestone:'scoped-semantic-facts-v1',thresholds:t,environment:freeze.environment,inputHashes:freeze.hashes,localArtifactHashes:{'freeze.json':sha256(await fs.readFile(root+'/freeze.json')),...artifacts},attempts:queue.attempts,missingStages,expected:{projects:data.cases.length,states:data.cases.flatMap(c=>c.stages).length,entities:data.cases.flatMap(c=>c.stages.flatMap(s=>s.gold.entities)).length,calls:data.cases.flatMap(c=>c.stages.flatMap(s=>s.gold.calls)).length},modelRequests:0,fallback:'NOT_IMPLEMENTED',micro,byLanguage,byGroup,novelEntities,temporal:temporalSummary,projects,
 limitations:['Author knew the implementation; not blind authoring or random sampling','Separate blind agent gold review before original observations, no external human attestation',PREVIOUS?'First spent corpus, no new novelty partition':'Original 14 novel/23 control/7 correlated temporal groups retained; group extras remain unattributed and penalized globally','Full stored graph, not retrieval packing/runtime dispatch/coding acceptance','Runtime declaration/overload facts measured on spent gold; not unseen confirmation, no LLM/provider requests, fallback or release']};
const text=JSON.stringify(result,null,2)+'\n';assert.ok(!/[A-Za-z]:[\\/]|Users[\\/]|Bearer /.test(text));const output=process.argv[2]??'evaluation/graph-semantic-facts/results.json';await fs.writeFile(output,text,{flag:'wx'});console.log(JSON.stringify({output,status:result.status,qualityGate:result.qualityGate,micro,byGroup,novelEntities,temporal:temporalSummary},null,2));
