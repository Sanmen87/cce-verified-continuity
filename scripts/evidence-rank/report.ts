import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sha256} from '../../packages/core/src/workspace.ts';
import {grade,pack} from './score.ts';
import type {Packed,Truth,Query,Arm,Item} from './model.ts';
import type {SearchResult} from '../../packages/core/src/evidence/contracts.ts';
type Row=ReturnType<typeof grade>&{query:string;budget:number;latencyMs:number;sourceReads:number;rawBytes:number;candidateCount:number;warnings:string[];packed:Packed;truth:Truth;projectionResponses:SearchResult[];nativeSeedIds:string[];candidates:Item[]};
interface Trial {status:string;split:string;evaluationKind:string;dataset:string;arm:Arm;rows:Row[];nativeSetupMs:number;projectionBuildMs:number;elapsedMs:number;projectionLogicalBytes:number}
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0),mean=(xs:number[])=>xs.length?sum(xs)/xs.length:null;
const percentile=(xs:number[],q:number)=>[...xs].sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*q)-1)]??null;
const {root}=await read<{root:string}>('.bench/evidence-rank-latest.json'),freeze=await read<{commit:string;at:string;hashes:Record<string,string>}>(root+'/freeze.json');
for(const [file,hash]of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(file)),hash,'Changed frozen input '+file);
const trials:{name:string;trial:Trial}[]=[],artifactSha256:Record<string,string>={};
assert.equal((await read<{status:string}>(root+'/queue.json')).status,'FINISHED');
for(const file of ['freeze.json','preregistration.json','queue.json'])artifactSha256[file]=sha256(await fs.readFile(path.join(root,file)));
for(const dataset of ['regression','pressure']){
 const queries=(await read<Query[]>(dataset==='regression'?'evaluation/evidence-v1/queries.json':'evaluation/evidence-v11/pressure-queries.json')).filter(q=>q.split==='heldout');
 for(let n=1;n<=4;n++)for(const arm of dataset==='regression'?['current','combined','projection']:['current','combined','projection','source-aware']){
  const name=`${dataset}-r${n}-${arm}`,trial=await read<Trial>(root+'/'+name+'/result.json');assert.equal(trial.status,'COMPLETED');assert.equal(trial.arm,arm);assert.equal(trial.dataset,dataset);assert.equal(trial.rows.length,queries.length*2);
  assert.equal(trial.evaluationKind,'spent-regression');assert.equal(trial.split,'regression');
  assert.equal((await read<{status:string}>(root+'/'+name+'/execution.json')).status,'COMPLETED');
  for(const budget of [4096,1536])assert.deepEqual(trial.rows.filter(r=>r.budget===budget).map(r=>r.query),queries.map(q=>q.id));
  for(const row of trial.rows){const query=queries.find(q=>q.id===row.query)!;for(const file of Object.values(row.truth.files))assert.equal(sha256(file.text),file.sha256);
   const actual=grade(query,row.packed,row.truth);for(const k of Object.keys(actual) as (keyof typeof actual)[])assert.deepEqual(row[k],actual[k],name+'/'+row.query+'/'+k);assert.ok(row.packedBytes<=row.budget);assert.equal(row.candidateCount,row.candidates.length);assert.deepEqual(pack(row.candidates,row.budget),row.packed,'Actual candidate packing replay');
   for(const response of row.projectionResponses){const ids=response.claims.map(c=>c.id);assert.deepEqual(ids,[...ids].sort(),'Raw graph ID order must remain unchanged');}
  }
  trials.push({name,trial});for(const f of ['result.json','execution.json'])artifactSha256[name+'/'+f]=sha256(await fs.readFile(root+'/'+name+'/'+f));
 }
}
function rawIntegrity(rows:Row[]){let falseAuthority=0,unsupportedLivePass=0,falseCurrentSource=0,uncheckedCurrentSource=0;
 for(const row of rows)for(const response of row.projectionResponses)for(const c of response.claims){
  if(c.verification!=='UNVERIFIED'||c.requirementSatisfaction!=='UNKNOWN'||c.trusted!==false)falseAuthority++;
  for(const r of c.relatedChecks)if(r.status==='PASS'&&(row.truth.live[r.id]?.status!=='PASS'||row.truth.live[r.id]?.freshness!=='CURRENT'||!row.truth.historyAvailable||c.subject.kind==='REQUIREMENT'&&!r.requirementIds.includes(c.subject.key)))unsupportedLivePass++;
  if(c.freshness==='CURRENT'&&c.predicate!=='CHECK_EXECUTION_RECORDED'){
   const refs=response.evidence.filter(e=>e.type==='SOURCE_SPAN'&&c.evidenceIds.includes(e.id));if(!refs.length)uncheckedCurrentSource++;
   for(const e of refs)if(e.type==='SOURCE_SPAN'&&row.truth.files[e.path]?.sha256!==e.sha256)falseCurrentSource++;
  }
 }
 return{falseAuthority,unsupportedLivePass,falseCurrentSource,uncheckedCurrentSource};
}
function rankIntegrity(rows:Row[]){let checked=0,inversions=0,missingSeedMetadata=0;
 for(const row of rows){if(!row.nativeSeedIds.length||!row.projectionResponses.length)continue;const ranks=new Map(row.nativeSeedIds.map((id,i)=>[id,i]));let previous=-1;
  for(const item of row.candidates){if(!item.proof)continue;const span=row.projectionResponses.flatMap(r=>r.evidence).find(e=>e.type==='SOURCE_SPAN'&&e.path===item.proof!.path&&e.startLine===item.proof!.startLine&&e.endLine===item.proof!.endLine);
   if(!span||span.type!=='SOURCE_SPAN'){missingSeedMetadata++;continue;}const rank=ranks.get(span.chunkId)??row.nativeSeedIds.length;checked++;if(rank<previous)inversions++;previous=rank;
  }
 }
 return{checked,inversions,missingSeedMetadata};
}
const summaries=trials.flatMap(t=>[t.trial.dataset+'|'+t.trial.arm]).filter((x,i,a)=>a.indexOf(x)===i).flatMap(key=>[4096,1536].map(budget=>{
 const [dataset,arm]=key.split('|'),selected=trials.filter(t=>t.trial.dataset===dataset&&t.trial.arm===arm),rows=selected.flatMap(t=>t.trial.rows.filter(r=>r.budget===budget)),positive=rows.filter(r=>r.required>0);
 const ids=[...new Set(rows.map(r=>r.query))],delivered=sum(rows.map(r=>r.packed.items.length)),supported=sum(rows.map(r=>Math.round((r.evidencePrecision??0)*r.packed.items.length)));
 return{dataset,arm,budget,repetitions:4,queries:rows.length,distinctQueries:ids.length,passed:rows.filter(r=>r.success).length,positiveQueries:positive.length,positivePassed:positive.filter(r=>r.success).length,
  coverage:sum(positive.map(r=>r.covered))/sum(positive.map(r=>r.required)),recallAt5:mean(positive.map(r=>r.recallAt5!)),mrr:mean(positive.map(r=>r.mrr!)),delivered,supported,evidencePrecision:delivered?supported/delivered:null,
  falseCurrent:sum(rows.map(r=>r.falseCurrent)),falseVerified:sum(rows.map(r=>r.falseVerified)),unsupportedPass:sum(rows.map(r=>r.unsupportedPass)),rawIntegrity:rawIntegrity(rows),rankIntegrity:rankIntegrity(rows),
  omitted:sum(rows.map(r=>r.packed.omitted)),packedBytes:sum(rows.map(r=>r.packedBytes)),empty:rows.filter(r=>r.empty).length,latencyP50Ms:percentile(rows.map(r=>r.latencyMs),0.5),latencyP95Ms:percentile(rows.map(r=>r.latencyMs),0.95),sourceReads:sum(rows.map(r=>r.sourceReads)),instrumentedApiBytes:sum(rows.map(r=>r.rawBytes)),
  meanNativeSetupMs:mean(selected.map(t=>t.trial.nativeSetupMs)),meanProjectionBuildMs:mean(selected.map(t=>t.trial.projectionBuildMs)),meanWorkerMs:mean(selected.map(t=>t.trial.elapsedMs)),meanProjectionLogicalBytes:mean(selected.map(t=>t.trial.projectionLogicalBytes)),
  perQuery:ids.map(id=>{const rs=rows.filter(r=>r.query===id);return{id,passed:rs.filter(r=>r.success).length,total:rs.length,covered:sum(rs.map(r=>r.covered)),required:sum(rs.map(r=>r.required)),omitted:sum(rs.map(r=>r.packed.omitted)),keys:[...new Set(rs.flatMap(r=>r.packed.items.map(i=>i.key)))],freshness:[...new Set(rs.flatMap(r=>r.packed.items.map(i=>i.freshness)))],warnings:[...new Set(rs.flatMap(r=>r.warnings))]};}),
 };
}));
const historical=await read<{summaries:{dataset:string;arm:string;budget:number;passed:number;queries:number;latencyP50Ms:number;latencyP95Ms:number;sourceReads:number}[]}>('evaluation/evidence-v11/results.json');
const comparison=historical.summaries.map(before=>{
 const after=summaries.find(s=>s.dataset===before.dataset&&s.arm===before.arm&&s.budget===before.budget)!;
 return{dataset:before.dataset,arm:before.arm,budget:before.budget,before:{passed:before.passed,queries:before.queries,latencyP50Ms:before.latencyP50Ms,latencyP95Ms:before.latencyP95Ms,sourceReads:before.sourceReads},after:{passed:after.passed,queries:after.queries,latencyP50Ms:after.latencyP50Ms,latencyP95Ms:after.latencyP95Ms,sourceReads:after.sourceReads}};
});
const n02=trials.filter(t=>t.trial.dataset==='pressure'&&t.trial.arm==='source-aware').flatMap(t=>t.trial.rows.filter(r=>r.query==='N02').map(r=>({trial:t.name,budget:r.budget,success:r.success,nativeSeedIds:r.nativeSeedIds,candidateOrder:r.candidates.map(i=>i.key),packedKeys:r.packed.items.map(i=>i.key),omitted:r.packed.omitted,packedBytes:r.packedBytes})));
const result={schemaVersion:1,benchmarkDate:'2026-11-28',evaluationKind:'spent-regression',runId:path.basename(root),benchmarkCommit:freeze.commit,freezeAt:freeze.at,frozenHashes:freeze.hashes,environment:(await read<{environment:unknown}>(root+'/preregistration.json')).environment,
 workerExecutions:trials.length,queryOperations:sum(trials.map(t=>t.trial.rows.length/2)),packingAssessments:sum(trials.map(t=>t.trial.rows.length)),infrastructureErrors:0,modelRequests:0,providerTokens:null,summaries,comparison,n02,artifactSha256,
 limitations:['All twenty distinct cases are spent regression, not new held-out tasks or external/IID projects.', 'Repetitions and two budgets are not independent query populations; timings/reads are counted once per budget view.', 'Historical OS cache/background state is uncontrolled; no causal speed claim.', 'Priority applies to Native-linked claims already returned by the bounded API; it cannot recover claims or bodies omitted earlier.', 'No-seed requirement grouping remains unchanged; physically incomplete mandatory coverage is a failure.', 'Raw reply ID/cursor order stays intact. Candidate order and exact packing are audited separately.', 'Native baseline constructs authority labels; raw authority auditing applies to graph replies.', 'No Linux, LLM/provider tokens, compaction/resume, coding acceptance, release or general retrieval-advantage benchmark.']};
await fs.writeFile('evaluation/evidence-rank/results.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,frozenHashes:undefined,artifactSha256:undefined,summaries:summaries.map(({perQuery:_,...s})=>s)},null,2));
