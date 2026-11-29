import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
import {preflight,assertReviewed,BASE} from './preflight.ts';
const exec=promisify(execFile),data=await preflight(),mode=process.argv[2],pointer='.bench/graph-unseen-v3-latest.json';
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const git=async(args:string[])=>(await exec('git',args,{windowsHide:true})).stdout.trim();
const files=(await git(['ls-files','packages','scripts/graph-quality','scripts/graph-adversarial','scripts/graph-unseen-v3','evaluation/graph-unseen-v3','evaluation/graph-adversarial/gold.schema.json','evaluation/graph-quality/gold.schema.json','package.json','package-lock.json','evaluation/graph-inheritance-v3/results.json'])).split(/\r?\n/).filter(f=>f&&f!==BASE+'/results.json');
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async f=>[f,sha256(await fs.readFile(f))])));
if(mode==='--preflight')console.log(JSON.stringify({projects:data.cases.length,states:data.cases.flatMap(c=>c.stages).length,review:data.review.status,manifest:data.corpusDigest,groups:data.groupCounts,runtimePin:data.runtimePin,producerObservations:0}));
else if(mode==='--prepare'){
 await assertReviewed(data);await exec('git',['diff','--exit-code','HEAD'],{windowsHide:true});for(const f of ['scripts/graph-unseen-v3/evaluate.ts',BASE+'/review-package.json',BASE+'/protocol.md'])assert.ok(files.includes(f),'Commit '+f);
 const root=path.resolve('.bench/graph-unseen-v3/'+new Date().toISOString().replace(/[:.]/g,'-'));await fs.mkdir(root,{recursive:true});await fs.writeFile(root+'/freeze.json',JSON.stringify({date:'2026-11-28',at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),corpusDigest:data.corpusDigest,runtimePin:data.runtimePin,order:data.cases.map(c=>c.spec.id),hashes:await hashes(),packageHashes:data.packageHashes,thresholds:data.manifest.thresholds,environment:{node:process.version,platform:process.platform,osRelease:os.release()},evaluationKind:'unseen-to-producer-first-observation',modelRequests:0},null,2),{flag:'wx'});await fs.writeFile(pointer,JSON.stringify({root},null,2));console.log(root);
}else if(mode==='--run'){
 await assertReviewed(data);const {root}=await read<{root:string}>(pointer),freeze=await read<{hashes:unknown}>(root+'/freeze.json');assert.deepEqual(await hashes(),freeze.hashes,'Frozen inputs changed');const attempts=[];
 for(const c of data.cases){const out=root+'/'+c.spec.id;assert.equal(await fs.stat(out).catch(()=>null),null,'Fresh case required');await fs.mkdir(out);await fs.writeFile(out+'/source-plan.json',JSON.stringify({id:c.spec.id,base:path.resolve(BASE),stages:c.stages.map(s=>({id:s.stage.id,files:s.stage.files}))}));await fs.writeFile(root+'/queue.json',JSON.stringify({status:'RUNNING',project:c.spec.id,attempts}));
  try{const r=await exec(process.execPath,['--experimental-strip-types','scripts/graph-adversarial/worker.ts',out],{windowsHide:true,timeout:180000,maxBuffer:1048576});await fs.writeFile(out+'/execution.json',JSON.stringify({status:'COMPLETED',stdout:r.stdout,stderr:r.stderr}));attempts.push({project:c.spec.id,status:'COMPLETED'});}catch(error){await fs.writeFile(out+'/execution.json',JSON.stringify({status:'PRODUCER_OR_HARNESS_ERROR',error:String(error)}));attempts.push({project:c.spec.id,status:'PRODUCER_OR_HARNESS_ERROR'});}console.log(JSON.stringify(attempts.at(-1)));
 }await fs.writeFile(root+'/queue.json',JSON.stringify({status:attempts.every(a=>a.status==='COMPLETED')?'FINISHED':'FINISHED_WITH_ERRORS',attempts},null,2));
}else throw Error('Use --preflight | --prepare | --run');
