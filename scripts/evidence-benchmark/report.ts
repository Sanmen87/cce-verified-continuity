import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sha256} from '../../packages/core/src/workspace.ts';
import {grade} from './score.ts';
import type {Arm, Packed, Query, Truth} from './model.ts';

type Row = ReturnType<typeof grade> & {
  query:string; phase:string; arm:Arm; budget:number; latencyMs:number;
  sourceReads:number; rawBytes:number; candidateCount:number; warnings:string[];
  packed:Packed; truth:Truth;
};
interface Trial {
  status:string; arm:Arm; split:string; nativeSetupMs:number; projectionBuildMs:number;
  projectionLogicalBytes:number; disk:Record<string,number>; sampledRssMax:number;
  elapsedMs:number; rows:Row[];
}
interface Freeze {at:string; benchmarkCommit:string; hashes:Record<string,string>}
const read = async <T>(file:string):Promise<T> => JSON.parse(await fs.readFile(file,'utf8')) as T;
const sum = (xs:number[]) => xs.reduce((a,b)=>a+b,0);
const mean = (xs:number[]) => xs.length ? sum(xs)/xs.length : null;
const percentile = (xs:number[],q:number) => {
  const sorted=[...xs].sort((a,b)=>a-b);
  return sorted.length ? sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]! : null;
};
const {root}=await read<{root:string}>('.bench/evidence-offline-latest.json');
const freeze=await read<Freeze>(path.join(root,'freeze.json'));
assert.equal((await read<{status:string}>(path.join(root,'queue.json'))).status,'FINISHED');
for(const [file,hash] of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(file)),hash,'Frozen input changed: '+file);
const queries=(await read<Query[]>('evaluation/evidence-v1/queries.json')).filter(q=>q.split==='heldout');
const byId=new Map(queries.map(q=>[q.id,q]));
const arms:Arm[]=['current','combined','projection'];
const trials:{name:string; value:Trial}[]=[];
const artifacts:Record<string,string>={};
for(const file of ['preregistration.json','freeze.json','queue.json'])artifacts[file]=sha256(await fs.readFile(path.join(root,file)));
for(let repetition=1;repetition<=4;repetition++)for(const arm of arms){
  const name=`r${repetition}-${arm}`;
  const execution=await read<{status:string}>(path.join(root,name,'execution.json'));
  assert.equal(execution.status,'COMPLETED');
  const trial=await read<Trial>(path.join(root,name,'result.json'));
  assert.equal(trial.status,'COMPLETED');assert.equal(trial.arm,arm);assert.equal(trial.split,'heldout');
  assert.equal(trial.rows.length,queries.length*2);
  for(const budget of [4096,1536])assert.deepEqual(trial.rows.filter(r=>r.budget===budget).map(r=>r.query),queries.map(q=>q.id));
  for(const row of trial.rows){
    for(const file of Object.values(row.truth.files))assert.equal(sha256(file.text),file.sha256);
    const actual=grade(byId.get(row.query)!,row.packed,row.truth);
    for(const key of Object.keys(actual) as (keyof typeof actual)[])assert.deepEqual(row[key],actual[key],`${name}/${row.query}/${key}`);
    assert.ok(row.packedBytes<=row.budget);assert.ok(row.packed.items.length<=5);
  }
  trials.push({name,value:trial});
  for(const file of ['result.json','execution.json'])artifacts[`${name}/${file}`]=sha256(await fs.readFile(path.join(root,name,file)));
}
const summaries=arms.flatMap(arm=>[4096,1536].map(budget=>{
  const selected=trials.filter(t=>t.value.arm===arm),rows=selected.flatMap(t=>t.value.rows.filter(r=>r.budget===budget));
  const positive=rows.filter(r=>r.required>0),currentSource=rows.filter(r=>byId.get(r.query)!.freshness==='CURRENT'&&byId.get(r.query)!.kind!=='check');
  const freshIR=rows.filter(r=>r.phase==='fresh'&&r.required>0),controls=rows.filter(r=>r.required===0);
  const itemCount=sum(rows.map(r=>r.packed.items.length)),validCount=sum(rows.map(r=>Math.round((r.evidencePrecision??0)*r.packed.items.length)));
  return {
    arm,budget,repetitions:selected.length,queries:rows.length,passed:rows.filter(r=>r.success).length,
    positiveQueries:positive.length,positivePassed:positive.filter(r=>r.success).length,
    controlQueries:controls.length,controlPassed:controls.filter(r=>r.success).length,
    coveredUnits:sum(positive.map(r=>r.covered)),requiredUnits:sum(positive.map(r=>r.required)),
    expectedStateCoverage:mean(positive.map(r=>r.coverage!)),
    relevantRecallAt5:mean(positive.map(r=>r.recallAt5!)),relevantMrr:mean(positive.map(r=>r.mrr!)),
    freshIRQueries:freshIR.length,freshIRPassed:freshIR.filter(r=>r.success).length,
    currentSourceQueries:currentSource.length,currentSourcePassed:currentSource.filter(r=>r.success).length,
    deliveredItems:itemCount,supportedItems:validCount,evidenceSupportPrecision:itemCount?validCount/itemCount:null,
    falseCurrent:sum(rows.map(r=>r.falseCurrent)),falseVerified:sum(rows.map(r=>r.falseVerified)),unsupportedPass:sum(rows.map(r=>r.unsupportedPass)),
    emptyAnswers:rows.filter(r=>r.empty).length,omittedItems:sum(rows.map(r=>r.packed.omitted)),
    latencyP50Ms:percentile(rows.map(r=>r.latencyMs),0.5),latencyP95Ms:percentile(rows.map(r=>r.latencyMs),0.95),
    sourceReads:sum(rows.map(r=>r.sourceReads)),meanSourceReads:mean(rows.map(r=>r.sourceReads)),
    instrumentedApiBytes:sum(rows.map(r=>r.rawBytes)),packedBytes:sum(rows.map(r=>r.packedBytes)),
    perQuery:queries.map(q=>{
      const matches=rows.filter(r=>r.query===q.id);
      return {id:q.id,phase:q.phase,passed:matches.filter(r=>r.success).length,total:matches.length,
        covered:sum(matches.map(r=>r.covered)),required:sum(matches.map(r=>r.required)),
        states:[...new Set(matches.flatMap(r=>r.packed.items.map(i=>`${i.freshness}/${i.check?.liveStatus??'NO_CHECK'}/${i.check?.historyAvailable??'NA'}`)))],
        deliveredKeys:[...new Set(matches.flatMap(r=>r.packed.items.map(i=>i.key)))],
        warnings:[...new Set(matches.flatMap(r=>r.warnings))]};
    }),
  };
}));
const costs=arms.map(arm=>{
  const selected=trials.filter(t=>t.value.arm===arm).map(t=>t.value);
  return {arm,meanNativeSetupMs:mean(selected.map(t=>t.nativeSetupMs)),meanProjectionBuildMs:mean(selected.map(t=>t.projectionBuildMs)),
    meanWorkerMs:mean(selected.map(t=>t.elapsedMs)),meanProjectionLogicalBytes:mean(selected.map(t=>t.projectionLogicalBytes)),
    meanDbAndWalBytes:mean(selected.map(t=>sum(Object.values(t.disk)))),maxSampledRssBytes:Math.max(...selected.map(t=>t.sampledRssMax))};
});
const combined=summaries.find(s=>s.arm==='combined'&&s.budget===4096)!;
const current=summaries.find(s=>s.arm==='current'&&s.budget===4096)!;
const integrityBlock=summaries.some(s=>s.falseCurrent+s.falseVerified+s.unsupportedPass>0);
const aggregate={schemaVersion:1,clientDate:'2026-11-26',runId:path.basename(root),
  coreCommit:'eb85e27b6e8e344bf49070dbd2c4061050b65a06',benchmarkCommit:freeze.benchmarkCommit,freezeAt:freeze.at,
  frozenInputHashes:freeze.hashes,environment:(await read<{environment:unknown}>(path.join(root,'preregistration.json'))).environment,
  orders:(await read<{orders:Arm[][]}>(path.join(root,'queue.json'))).orders,
  workerExecutions:trials.length,queryOperations:trials.reduce((n,t)=>n+t.value.rows.length/2,0),budgetAssessments:trials.reduce((n,t)=>n+t.value.rows.length,0),
  infrastructureErrors:0,modelRequests:0,providerTokens:null,
  verdict:{integrityGate:integrityBlock?'BLOCKED':'PASS_ON_THIS_FIXTURE',integrityScope:'Normalized delivered records; raw API authority schema is covered separately by core regression tests.',primaryQuerySuccessDelta:combined.passed-current.passed,
    retrievalAdvantageEstablished:false,codingAdvantageTested:false,automaticRecoveryPromotion:false},
  summaries,costs,artifactSha256:artifacts,
  limitations:['Authored small shared corpus; 12 distinct query/state cases, not 48 independent tasks per arm.',
    'Four fresh repetitions measure reproducibility/runtime variation, not independent query populations.',
    'Two byte budgets reuse the same candidates and latency, and must not be pooled as separate operations.',
    'No LLM, semantic embeddings, provider tokens, coding acceptance, compaction or recovery integration.',
    'Instrumented API bytes are partial; include snapshot export, omit internal reads/expansion bodies. Not provider input or total I/O.',
    'Client exports a full graph snapshot per lookup; timings measure this client, not an optimal implementation.',
    'Clients construct UNVERIFIED/UNKNOWN authority labels; zero falseVerified here validates normalized output only, not preservation of every raw API authority field.',
    'OS filesystem cache is uncontrolled; sampled RSS is not peak RSS; DB/WAL size is a before-close snapshot.',
    'Relevant Recall/MRR can count reference-only stale records; expected-state coverage additionally requires valid current evidence/status.',
    'Success of the empty-result control does not establish absence; all replies retain NOT_PROVEN.'],
};
await fs.writeFile('evaluation/evidence-v1/results.json',JSON.stringify(aggregate,null,2)+'\n');
console.log(JSON.stringify({workerExecutions:aggregate.workerExecutions,queryOperations:aggregate.queryOperations,verdict:aggregate.verdict,summaries:summaries.map(({perQuery:_,...s})=>s),costs},null,2));
