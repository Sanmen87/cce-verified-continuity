import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
const exec=promisify(execFile),mode=process.argv[2],pointer='.bench/evidence-v11-latest.json';
const read=async <T>(file:string):Promise<T>=>JSON.parse(await fs.readFile(file,'utf8')) as T;
const git=async(args:string[])=>(await exec('git',args,{windowsHide:true})).stdout.trim();
const inputs=(await git(['ls-files','packages','scripts/evidence-v11','scripts/evidence-benchmark/score.ts','scripts/evidence-benchmark/model.ts','evaluation/evidence-v1','evaluation/evidence-v11','package.json','package-lock.json'])).split(/\r?\n/).filter(f=>f&&!f.endsWith('/results.json'));
const hashes=async()=>Object.fromEntries(await Promise.all(inputs.map(async f=>[f,sha256(await fs.readFile(f))])));
const orders={regression:[['current','combined','projection'],['projection','combined','current'],['combined','current','projection'],['projection','current','combined']],pressure:[['current','combined','projection','source-aware'],['source-aware','projection','combined','current'],['combined','current','source-aware','projection'],['projection','source-aware','current','combined']]};
if(mode==='--prepare'){
 const root=path.resolve('.bench/evidence-v11/'+new Date().toISOString().replace(/[:.]/g,'-'));await fs.mkdir(root,{recursive:true});
 await fs.writeFile(root+'/preregistration.json',JSON.stringify({at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),hashes:await hashes(),orders,environment:{node:process.version,platform:process.platform,arch:process.arch,osRelease:os.release(),dependencies:(await read<{devDependencies:unknown}>('package.json')).devDependencies},modelRequests:0,historicalResultsSha256:sha256(await fs.readFile('evaluation/evidence-v1/results.json'))},null,2),{flag:'wx'});
 await fs.writeFile(pointer,JSON.stringify({root},null,2));console.log(root);process.exit(0);
}
const {root}=await read<{root:string}>(pointer);
async function execute(arm:string,name:string,split:string,dataset:string){
 const dir=path.join(root,name);assert.equal(await fs.stat(dir).catch(()=>null),null,'Fresh worker required');await fs.mkdir(dir);
 try{const result=await exec(process.execPath,['--experimental-strip-types','scripts/evidence-v11/worker.ts',arm,split,dir,dataset],{windowsHide:true,timeout:180000,maxBuffer:1048576});await fs.writeFile(dir+'/execution.json',JSON.stringify({status:'COMPLETED',stdout:result.stdout,stderr:result.stderr}));}
 catch(error){await fs.writeFile(dir+'/execution.json',JSON.stringify({status:'INFRASTRUCTURE_ERROR',error:String(error)}));throw error;}
 console.log(name+' completed');
}
if(mode==='--dev'){for(const arm of ['current','combined','projection','source-aware'])await execute(arm,'dev-'+arm,'dev','regression');}
else if(mode==='--freeze'){
 await exec('git',['diff','--exit-code','HEAD'],{windowsHide:true});
 for(const file of ['scripts/evidence-v11/run.ts','scripts/evidence-v11/adapters.ts','evaluation/evidence-v11/protocol.md','evaluation/evidence-v11/pressure-corpus.json','evaluation/evidence-v11/pressure-queries.json'])assert.ok(inputs.includes(file),'Commit input '+file);
 for(const arm of ['current','combined','projection','source-aware'])assert.equal((await read<{status:string}>(root+'/dev-'+arm+'/result.json')).status,'COMPLETED');
 await fs.writeFile(root+'/freeze.json',JSON.stringify({at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),hashes:await hashes(),orders},null,2),{flag:'wx'});console.log('Frozen before regression/pressure measurement');
}else if(mode==='--reuse-regression'){
 const source=path.resolve(process.argv[3]??'');assert.ok(source.startsWith(path.resolve('.bench/evidence-v11')+path.sep)&&source!==root,'Source must be a separate archived run');
 const before=await read<{commit:string;hashes:Record<string,string>}>(source+'/freeze.json'),after=await read<{hashes:Record<string,string>}>(root+'/freeze.json');
 const exceptions=['evaluation/evidence-v11/pressure-corpus.json','evaluation/evidence-v11/protocol.md','scripts/evidence-v11/author-fixture.mjs','scripts/evidence-v11/budget.test.ts','scripts/evidence-v11/run.ts','scripts/evidence-v11/report.ts'];
 for(const [file,hash]of Object.entries(before.hashes))if(!exceptions.includes(file))assert.equal(after.hashes[file],hash,'Changed runtime/regression input '+file);
 assert.equal((await read<{status:string}>(source+'/queue-regression.json')).status,'FINISHED');assert.equal((await read<{status:string}>(source+'/queue-pressure.json')).status,'INFRASTRUCTURE_ERROR');
 assert.equal(await fs.stat(source+'/pressure-r1-current/result.json').catch(()=>null),null);assert.equal(await fs.stat(source+'/pressure-r1-current/progress.json').catch(()=>null),null);
 const failed=await read<{error:string}>(source+'/pressure-r1-current/execution.json');assert.ok(failed.error.includes('Requirement must quote a unique part'));
 for(let repetition=1;repetition<=4;repetition++)for(const arm of ['current','combined','projection']){const name=`regression-r${repetition}-${arm}`,dir=root+'/'+name;assert.equal(await fs.stat(dir).catch(()=>null),null);await fs.mkdir(dir);for(const file of ['result.json','execution.json'])await fs.writeFile(dir+'/'+file,await fs.readFile(source+'/'+name+'/'+file),{flag:'wx'});}
 for(const [src,dest]of [['freeze.json','regression-source-freeze.json'],['queue-pressure.json','preserved-invalid-pressure.json']])await fs.writeFile(root+'/'+dest,await fs.readFile(source+'/'+src),{flag:'wx'});
 await fs.writeFile(root+'/regression-reuse.json',JSON.stringify({sourceRunId:path.basename(source),sourceCommit:before.commit,verifiedRuntimeInputs:true,exceptions,reusedWorkers:12,preservedInvalidPressureAttempts:1,invalidPressureQueryOperations:0},null,2),{flag:'wx'});
 await fs.writeFile(root+'/queue-regression.json',JSON.stringify({status:'FINISHED',reused:true,sourceRunId:path.basename(source),orders:orders.regression}),{flag:'wx'});console.log('Reused 12 verified regression result/execution records; original workspaces preserved');
}else if(mode==='--regression'||mode==='--pressure-heldout'){
 const dataset=mode==='--regression'?'regression':'pressure',freeze=await read<{hashes:unknown}>(root+'/freeze.json');assert.deepEqual(await hashes(),freeze.hashes);
 const queue=root+'/queue-'+dataset+'.json';
 try{for(let repetition=0;repetition<4;repetition++)for(const arm of orders[dataset][repetition]!){const active=`${dataset}-r${repetition+1}-${arm}`;await fs.writeFile(queue,JSON.stringify({status:'RUNNING',active,orders:orders[dataset]}));await execute(arm,active,'heldout',dataset);}await fs.writeFile(queue,JSON.stringify({status:'FINISHED',orders:orders[dataset]}));}
 catch(error){await fs.writeFile(queue,JSON.stringify({status:'INFRASTRUCTURE_ERROR',error:String(error)}));throw error;}
}else throw Error('Usage: --prepare | --dev | --freeze | --regression | --pressure-heldout | --reuse-regression <archived-run>');
