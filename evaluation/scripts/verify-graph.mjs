// Public saved-artifact audit: immutable reports + frozen gold target arithmetic, no Git history/LLM.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {scoreTargets} from '../../scripts/graph-adversarial/metrics.ts';
const repo=fileURLToPath(new URL('../../',import.meta.url)),read=async file=>JSON.parse(await fs.readFile(path.join(repo,file),'utf8'));
const specs=[
 ['graph-adversarial','results.json','cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02','graph-adversarial'],
 ['graph-resolver-fix','results.json','ad7d2ba42c75b4325299894bace4204b505c24fad73a6ddf3cba5a10e8b78b73','graph-adversarial'],
 ['graph-inheritance-v3','results.json','726fef374590d14b98a9cc6d8b5531eaad644514b4dd3b77b06d2482e6494c42','graph-adversarial'],
 ['graph-unseen-v3','results.json','66a13208c7f9e8eef94313fcf8f2815f441ed6e5413f7d11d1b6af80ed877677','graph-unseen-v3'],
 ['graph-binding-v4','results.json','7f54a4b382535aeba28a3a2b6ba90b04198b5583591b257695396d557cba8f6b','graph-unseen-v3'],
 ['graph-binding-v4','previous-corpus-results.json','e7a9583d6f1caeb5832cc99c0a4b8a9330dc1d60e3e6f88642d26be18540f784','graph-adversarial'],
 ['graph-semantic-facts','results.json','8a735e57ac96b4605301cd616a7c942372ab3f14ec16a28f9791683472906487','graph-unseen-v3'],
 ['graph-semantic-facts','previous-corpus-results.json','34245edb8b59aff5fd857a85e0489717d63a6bffdc316637b6640fd2c2ee4e11','graph-adversarial'],
];
const sha=data=>createHash('sha256').update(data).digest('hex');
const reports=[];let states=0;
for(const [folder,file,hash,corpus]of specs){
 const where='evaluation/'+folder+'/'+file,bytes=await fs.readFile(path.join(repo,where));assert.equal(sha(bytes),hash,'Historical result changed: '+where);
 const r=JSON.parse(bytes),manifest=await read('evaluation/'+corpus+'/manifest.json');assert.equal(r.modelRequests,0);assert.equal(r.status,'COMPLETED');
 const arms={native:[],evidenceGraph:[]};let concrete=0,supported=0;
 for(const project of r.projects)for(const stage of project.stages){
  assert.equal(stage.status,'COMPLETED');const result=stage.result,spec=manifest.cases.find(c=>c.id===project.projectId)?.stages.find(s=>s.id===result.stageId);assert.ok(spec);
  const goldBytes=await fs.readFile(path.join(repo,'evaluation',corpus,spec.goldPath));assert.equal(sha(goldBytes),spec.goldSha256);
  const gold=JSON.parse(goldBytes);for(const source of spec.files){const content=await fs.readFile(path.join(repo,'evaluation',corpus,source.artifact));assert.equal(sha(content),source.sha256);}
  for(const arm of Object.keys(arms)){
   const stored=result[arm],raw=[...stored.rows.flatMap(row=>row.predictions),...stored.extra],scored=scoreTargets(gold.calls,raw);
   assert.deepEqual(scored,stored,'Gold target score differs: '+where+'/'+project.projectId+'/'+result.stageId+'/'+arm);arms[arm].push(scored);
  }
  concrete+=result.claims.concrete;supported+=result.claims.supported;states++;
 }
 for(const [arm,list]of Object.entries(arms)){
  const sum=key=>list.reduce((n,r)=>n+r[key],0),expected={tp:sum('tp'),fp:sum('fp'),concrete:sum('concrete'),eligible:sum('eligible'),resolved:sum('resolved'),fn:sum('fn'),expectedUnknown:sum('expectedUnknown'),unsafeGuesses:sum('unsafeGuesses'),correctUnknown:sum('correctUnknown')};
  for(const [key,value]of Object.entries(expected))assert.equal(r.micro[arm][key],value,where+': '+arm+'/'+key);
  assert.equal(r.micro[arm].resolvedPrecision,expected.concrete?expected.tp/expected.concrete:null);assert.equal(r.micro[arm].eligibleRecall,expected.eligible?expected.resolved/expected.eligible:null);
 }
 assert.equal(r.micro.claims.concrete,concrete);assert.equal(r.micro.claims.supported,supported);assert.equal(r.micro.claims.supportPrecision,concrete?supported/concrete:null);
 reports.push({file:where,qualityGate:r.qualityGate,tp:r.micro.native.tp,fp:r.micro.native.fp,unsafe:r.micro.native.unsafeGuesses});
}
console.log(JSON.stringify({status:'PASS',scope:'SAVED_GRAPH_REPORTS_AND_GOLD_ARITHMETIC_NOT_NEW_SEMANTIC_ACCEPTANCE',reports,states,modelRequests:0}));
