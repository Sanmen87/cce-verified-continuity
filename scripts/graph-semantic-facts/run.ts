// New wrapper for two spent corpora; original producers, scorers, gold and reports remain frozen.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
import {auditedData,read,BASE,POINTER,OUTPUT,PREVIOUS} from './shared.ts';
const exec=promisify(execFile),data=await auditedData(),mode=process.argv[2];
const git=async(args:string[])=>(await exec('git',args,{windowsHide:true})).stdout.trim();
const files=(await git(['ls-files','packages','scripts/graph-quality','scripts/graph-adversarial','scripts/graph-unseen-v3','scripts/graph-semantic-facts','evaluation/graph-quality','evaluation/graph-adversarial','evaluation/graph-unseen-v3','evaluation/graph-semantic-facts','evaluation/graph-binding-v4','scripts/graph-binding-v4','evaluation/graph-inheritance-v3/results.json','evaluation/graph-resolver-fix/results.json','tests/scoped-semantic-facts.test.ts','release/public-tests.json','package.json','package-lock.json'])).split(/\r?\n/).filter(f=>f&&f!=='evaluation/graph-semantic-facts/results.json'&&f!=='evaluation/graph-semantic-facts/previous-corpus-results.json');
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async f=>[f,sha256(await fs.readFile(f))])));
type Freeze={date:string;commit:string;hashes:Record<string,string>;historical:unknown;runtimePin:unknown;environment:unknown};
if(mode==='--prepare'){
 await exec('git',['diff','--exit-code','HEAD'],{windowsHide:true});
 for(const f of ['scripts/graph-semantic-facts/report.ts','scripts/graph-semantic-facts/shared.ts','evaluation/graph-semantic-facts/protocol.md','tests/scoped-semantic-facts.test.ts'])assert.ok(files.includes(f),'Commit '+f);
 const root=path.resolve('.bench/graph-semantic-facts/'+(PREVIOUS?'previous-':'unseen-')+new Date().toISOString().replace(/[:.]/g,'-'));await fs.mkdir(root,{recursive:true});
 const freeze:Freeze={date:'2026-11-29',commit:await git(['rev-parse','HEAD']),hashes:await hashes(),historical:data.historical,runtimePin:{algorithm:'scoped-resolver-v5',classification:'corrected-on-spent-regression'},environment:{node:process.version,platform:process.platform,osRelease:os.release()}};
 await fs.writeFile(root+'/freeze.json',JSON.stringify(freeze,null,2),{flag:'wx'});await fs.writeFile(POINTER,JSON.stringify({root},null,2));console.log(JSON.stringify({prepared:true,corpus:BASE,projects:data.cases.length,states:data.cases.flatMap(c=>c.stages).length,modelRequests:0}));
}else{
 const {root}=await read<{root:string}>(POINTER),freeze=await read<Freeze>(root+'/freeze.json');
 assert.deepEqual(await hashes(),freeze.hashes,'Frozen inputs changed');assert.deepEqual(data.historical,freeze.historical);
 if(mode==='--run'){
  const attempts=[];
  for(const c of data.cases){
   const out=root+'/'+c.spec.id;assert.equal(await fs.stat(out).catch(()=>null),null,'Fresh case required');await fs.mkdir(out);
   await fs.writeFile(out+'/source-plan.json',JSON.stringify({id:c.spec.id,base:path.resolve(BASE),stages:c.stages.map(s=>({id:s.stage.id,files:s.stage.files}))}));
   await fs.writeFile(root+'/queue.json',JSON.stringify({status:'RUNNING',project:c.spec.id,attempts}));
   try{const r=await exec(process.execPath,['--experimental-strip-types','scripts/graph-adversarial/worker.ts',out],{windowsHide:true,timeout:180000,maxBuffer:1048576});await fs.writeFile(out+'/execution.json',JSON.stringify({status:'COMPLETED',stdout:r.stdout,stderr:r.stderr}));attempts.push({project:c.spec.id,status:'COMPLETED'});}
   catch(error){await fs.writeFile(out+'/execution.json',JSON.stringify({status:'PRODUCER_OR_HARNESS_ERROR',error:String(error)}));attempts.push({project:c.spec.id,status:'PRODUCER_OR_HARNESS_ERROR'});}
   console.log(JSON.stringify(attempts.at(-1)));
  }
  await fs.writeFile(root+'/queue.json',JSON.stringify({status:attempts.every(a=>a.status==='COMPLETED')?'FINISHED':'FINISHED_WITH_ERRORS',attempts},null,2));
 }else if(mode==='--report'||mode==='--verify'){
  const out=mode==='--report'?OUTPUT:root+'/recomputed-'+Date.now()+'.json';
  const r=await exec(process.execPath,['--experimental-strip-types','scripts/graph-semantic-facts/report.ts',out,...(PREVIOUS?['--previous']:[])],{windowsHide:true,maxBuffer:1048576});process.stdout.write(r.stdout);
  if(mode==='--verify'){
   assert.deepEqual(await read(out),await read(OUTPUT),'Saved report differs from frozen observations');
   const result=await read<{status:string;semanticRegressionGate:string;modelRequests:number}>(out);assert.equal(result.status,'COMPLETED');assert.equal(result.semanticRegressionGate,'PASS');assert.equal(result.modelRequests,0);
   console.log(JSON.stringify({savedArtifactAudit:'PASS',corpus:BASE,sha256:sha256(await fs.readFile(OUTPUT))}));
  }
 }else throw Error('Use --prepare | --run | --report | --verify [--previous]');
}
