import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
const exec=promisify(execFile),mode=process.argv[2],pointer='.bench/evidence-rank-latest.json';
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const git=async(args:string[])=>(await exec('git',args,{windowsHide:true})).stdout.trim();
const inputs=(await git(['ls-files','packages','scripts/evidence-rank','scripts/evidence-v11','scripts/evidence-benchmark/score.ts','scripts/evidence-benchmark/model.ts','evaluation/evidence-v1','evaluation/evidence-v11','evaluation/evidence-rank/protocol.md','package.json','package-lock.json'])).split(/\r?\n/).filter(Boolean);
const hashes=async()=>Object.fromEntries(await Promise.all(inputs.map(async f=>[f,sha256(await fs.readFile(f))])));
const orders={regression:[['current','combined','projection'],['projection','combined','current'],['combined','current','projection'],['projection','current','combined']],pressure:[['current','combined','projection','source-aware'],['source-aware','projection','combined','current'],['combined','current','source-aware','projection'],['projection','source-aware','current','combined']]};
if(mode==='--prepare'){
 const root=path.resolve('.bench/evidence-rank/'+new Date().toISOString().replace(/[:.]/g,'-'));await fs.mkdir(root,{recursive:true});
 await fs.writeFile(root+'/preregistration.json',JSON.stringify({benchmarkDate:'2026-11-28',at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),orders,hashes:await hashes(),environment:{node:process.version,platform:process.platform,arch:process.arch,osRelease:os.release(),dependencies:(await read<{devDependencies:unknown}>('package.json')).devDependencies},evaluationKind:'spent-regression',modelRequests:0},null,2),{flag:'wx'});
 await fs.writeFile(pointer,JSON.stringify({root},null,2));console.log(root);process.exit(0);
}
const {root}=await read<{root:string}>(pointer);
async function execute(arm:string,name:string,split:string,dataset:string){
 const dir=root+'/'+name;assert.equal(await fs.stat(dir).catch(()=>null),null,'Fresh worker required');await fs.mkdir(dir);
 try{const r=await exec(process.execPath,['--experimental-strip-types','scripts/evidence-rank/worker.ts',arm,split,dir,dataset],{windowsHide:true,timeout:180000,maxBuffer:1048576});await fs.writeFile(dir+'/execution.json',JSON.stringify({status:'COMPLETED',stdout:r.stdout,stderr:r.stderr}));}
 catch(error){await fs.writeFile(dir+'/execution.json',JSON.stringify({status:'INFRASTRUCTURE_ERROR',error:String(error)}));throw error;}
 console.log(name+' completed');
}
if(mode==='--dev'){for(const arm of ['current','combined','projection','source-aware'])await execute(arm,'dev-'+arm,'dev','regression');}
else if(mode==='--freeze'){
 await exec('git',['diff','--exit-code','HEAD'],{windowsHide:true});
 for(const file of ['scripts/evidence-rank/run.ts','scripts/evidence-rank/order.ts','scripts/evidence-rank/adapters.ts','scripts/evidence-rank/worker.ts','evaluation/evidence-rank/protocol.md'])assert.ok(inputs.includes(file),'Commit '+file);
 for(const arm of ['current','combined','projection','source-aware']){const dev=await read<{status:string;rows:{success:boolean}[]}>(root+'/dev-'+arm+'/result.json');assert.equal(dev.status,'COMPLETED');assert.ok(dev.rows.every(r=>r.success),'Dev acceptance '+arm);}
 await fs.writeFile(root+'/freeze.json',JSON.stringify({at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),hashes:await hashes(),orders,evaluationKind:'spent-regression'},null,2),{flag:'wx'});console.log('Frozen before spent-case regression');
}else if(mode==='--run'){
 const freeze=await read<{hashes:unknown}>(root+'/freeze.json');assert.deepEqual(await hashes(),freeze.hashes);
 try{for(const dataset of ['regression','pressure'] as const)for(let n=0;n<4;n++)for(const arm of orders[dataset][n]!){const active=`${dataset}-r${n+1}-${arm}`;await fs.writeFile(root+'/queue.json',JSON.stringify({status:'RUNNING',dataset,active,orders}));await execute(arm,active,'heldout',dataset);}await fs.writeFile(root+'/queue.json',JSON.stringify({status:'FINISHED',orders}));}
 catch(error){await fs.writeFile(root+'/queue.json',JSON.stringify({status:'INFRASTRUCTURE_ERROR',orders,error:String(error)}));throw error;}
}else throw Error('Usage: --prepare | --dev | --freeze | --run');
