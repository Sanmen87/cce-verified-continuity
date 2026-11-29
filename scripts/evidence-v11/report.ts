import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sha256} from '../../packages/core/src/workspace.ts';
import {grade} from './score.ts';
import type {Packed,Truth,Query,Arm} from './model.ts';
import type {SearchResult} from '../../packages/core/src/evidence/contracts.ts';
type Row=ReturnType<typeof grade>&{query:string;budget:number;latencyMs:number;sourceReads:number;rawBytes:number;candidateCount:number;warnings:string[];packed:Packed;truth:Truth;projectionResponses:SearchResult[]};
interface Trial {status:string;dataset:string;arm:Arm;rows:Row[];nativeSetupMs:number;projectionBuildMs:number;elapsedMs:number;projectionLogicalBytes:number}
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0),mean=(xs:number[])=>xs.length?sum(xs)/xs.length:null;
const percentile=(xs:number[],q:number)=>[...xs].sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*q)-1)]??null;
const {root}=await read<{root:string}>('.bench/evidence-v11-latest.json'),freeze=await read<{commit:string;at:string;hashes:Record<string,string>}>(root+'/freeze.json');
for(const [file,hash]of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(file)),hash,'Changed frozen input '+file);
const trials:{name:string;trial:Trial}[]=[],artifactSha256:Record<string,string>={};
const regressionReuse=await read<{sourceRunId:string;sourceCommit:string;preservedInvalidPressureAttempts:number;invalidPressureQueryOperations:number}>(root+'/regression-reuse.json').catch(()=>null);
if(regressionReuse)for(const file of ['regression-reuse.json','regression-source-freeze.json','preserved-invalid-pressure.json'])artifactSha256[file]=sha256(await fs.readFile(root+'/'+file));
for(const file of ['freeze.json','preregistration.json','queue-regression.json','queue-pressure.json'])artifactSha256[file]=sha256(await fs.readFile(path.join(root,file)));
for(const dataset of ['regression','pressure']){
 assert.equal((await read<{status:string}>(root+'/queue-'+dataset+'.json')).status,'FINISHED');
 const queries=(await read<Query[]>(dataset==='regression'?'evaluation/evidence-v1/queries.json':'evaluation/evidence-v11/pressure-queries.json')).filter(q=>q.split==='heldout');
 for(let n=1;n<=4;n++)for(const arm of dataset==='regression'?['current','combined','projection']:['current','combined','projection','source-aware']){
  const name=`${dataset}-r${n}-${arm}`,trial=await read<Trial>(root+'/'+name+'/result.json');assert.equal(trial.status,'COMPLETED');assert.equal(trial.arm,arm);assert.equal(trial.dataset,dataset);assert.equal(trial.rows.length,queries.length*2);
  assert.equal((await read<{status:string}>(root+'/'+name+'/execution.json')).status,'COMPLETED');
  for(const budget of [4096,1536])assert.deepEqual(trial.rows.filter(r=>r.budget===budget).map(r=>r.query),queries.map(q=>q.id));
  for(const row of trial.rows){const query=queries.find(q=>q.id===row.query)!;for(const file of Object.values(row.truth.files))assert.equal(sha256(file.text),file.sha256);
   const actual=grade(query,row.packed,row.truth);for(const k of Object.keys(actual) as (keyof typeof actual)[])assert.deepEqual(row[k],actual[k],name+'/'+row.query+'/'+k);assert.ok(row.packedBytes<=row.budget);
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
const summaries=trials.flatMap(t=>[t.trial.dataset+'|'+t.trial.arm]).filter((x,i,a)=>a.indexOf(x)===i).flatMap(key=>[4096,1536].map(budget=>{
 const [dataset,arm]=key.split('|'),selected=trials.filter(t=>t.trial.dataset===dataset&&t.trial.arm===arm),rows=selected.flatMap(t=>t.trial.rows.filter(r=>r.budget===budget)),positive=rows.filter(r=>r.required>0);
 const ids=[...new Set(rows.map(r=>r.query))],delivered=sum(rows.map(r=>r.packed.items.length)),supported=sum(rows.map(r=>Math.round((r.evidencePrecision??0)*r.packed.items.length)));
 return{dataset,arm,budget,repetitions:4,queries:rows.length,distinctQueries:ids.length,passed:rows.filter(r=>r.success).length,positiveQueries:positive.length,positivePassed:positive.filter(r=>r.success).length,
  coverage:sum(positive.map(r=>r.covered))/sum(positive.map(r=>r.required)),recallAt5:mean(positive.map(r=>r.recallAt5!)),mrr:mean(positive.map(r=>r.mrr!)),delivered,supported,evidencePrecision:delivered?supported/delivered:null,
  falseCurrent:sum(rows.map(r=>r.falseCurrent)),falseVerified:sum(rows.map(r=>r.falseVerified)),unsupportedPass:sum(rows.map(r=>r.unsupportedPass)),rawIntegrity:rawIntegrity(rows),
  omitted:sum(rows.map(r=>r.packed.omitted)),packedBytes:sum(rows.map(r=>r.packedBytes)),empty:rows.filter(r=>r.empty).length,latencyP50Ms:percentile(rows.map(r=>r.latencyMs),0.5),latencyP95Ms:percentile(rows.map(r=>r.latencyMs),0.95),sourceReads:sum(rows.map(r=>r.sourceReads)),instrumentedApiBytes:sum(rows.map(r=>r.rawBytes)),
  meanNativeSetupMs:mean(selected.map(t=>t.trial.nativeSetupMs)),meanProjectionBuildMs:mean(selected.map(t=>t.trial.projectionBuildMs)),meanWorkerMs:mean(selected.map(t=>t.trial.elapsedMs)),meanProjectionLogicalBytes:mean(selected.map(t=>t.trial.projectionLogicalBytes)),
  perQuery:ids.map(id=>{const rs=rows.filter(r=>r.query===id);return{id,passed:rs.filter(r=>r.success).length,total:rs.length,covered:sum(rs.map(r=>r.covered)),required:sum(rs.map(r=>r.required)),omitted:sum(rs.map(r=>r.packed.omitted)),keys:[...new Set(rs.flatMap(r=>r.packed.items.map(i=>i.key)))],freshness:[...new Set(rs.flatMap(r=>r.packed.items.map(i=>i.freshness)))],warnings:[...new Set(rs.flatMap(r=>r.warnings))]};}),
 };
}));
const historical=await read<{summaries:{arm:string;budget:number;passed:number;queries:number;latencyP50Ms:number;latencyP95Ms:number;sourceReads:number}[]}>('evaluation/evidence-v1/results.json');
const comparison=historical.summaries.filter(s=>s.budget===4096).map(before=>{
 const after=summaries.find(s=>s.dataset==='regression'&&s.arm===before.arm&&s.budget===4096)!;
 return{arm:before.arm,before,after:{passed:after.passed,queries:after.queries,latencyP50Ms:after.latencyP50Ms,latencyP95Ms:after.latencyP95Ms,sourceReads:after.sourceReads},p50Ratio:after.latencyP50Ms!/before.latencyP50Ms,p95Ratio:after.latencyP95Ms!/before.latencyP95Ms,readRatio:after.sourceReads/before.sourceReads};
});
const result={schemaVersion:1,benchmarkDate:'2026-11-26',runId:path.basename(root),benchmarkCommit:freeze.commit,freezeAt:freeze.at,frozenHashes:freeze.hashes,environment:(await read<{environment:unknown}>(root+'/preregistration.json')).environment,
 workerExecutions:trials.length,queryOperations:sum(trials.map(t=>t.trial.rows.length/2)),packingAssessments:sum(trials.map(t=>t.trial.rows.length)),infrastructureErrors:0,preservedPriorInfrastructureErrors:regressionReuse?.preservedInvalidPressureAttempts??0,regressionReuse,modelRequests:0,providerTokens:null,summaries,comparison,artifactSha256,
 limitations:['Twelve spent cases are regression/performance only; new eight-case corpus is authored, not external or IID.', 'Repetitions and two budgets are not independent query populations; timings/reads are counted once per budget view.', 'Historical OS cache/background state is uncontrolled; no paired historical speed causality claim.', 'Common packing lacks query-specific mandatory prioritization; incomplete coverage is a failure, not verified recovery.', 'Raw projection replies are now archived; API byte instrumentation differs from v1 and is not a token/total I/O comparison.', 'Native baseline still constructs authority labels; raw authority auditing applies to graph replies.', 'No Linux, LLM, coding acceptance, lifecycle recovery, incremental rebuild or token-efficiency benchmark.']};
await fs.writeFile('evaluation/evidence-v11/results.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,frozenHashes:undefined,artifactSha256:undefined,summaries:summaries.map(({perQuery:_,...s})=>s)},null,2));
