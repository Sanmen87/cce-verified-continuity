import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
import {loadDev} from './validate.ts';
const exec=promisify(execFile),pointer='.bench/graph-quality-dev-latest.json',mode=process.argv[2];
const read=async<T>(f:string):Promise<T>=>JSON.parse(await fs.readFile(f,'utf8')) as T;
const git=async(args:string[])=>(await exec('git',args,{windowsHide:true})).stdout.trim();
const files=(await git(['ls-files','packages','scripts/graph-quality','evaluation/graph-quality','package.json','package-lock.json'])).split(/\r?\n/).filter(f=>f&&!/\/dev-(?:initial-invalid-)?results\.json$/.test(f));
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async f=>[f,sha256(await fs.readFile(f))])));
const data=await loadDev();
if(mode==='--prepare'){
 await exec('git',['diff','--exit-code','HEAD'],{windowsHide:true});for(const f of ['scripts/graph-quality/evaluate.ts','scripts/graph-quality/collect.ts','evaluation/graph-quality/manifest.json','evaluation/graph-quality/protocol.md'])assert.ok(files.includes(f),'Commit '+f);
 const root=path.resolve('.bench/graph-quality-dev/'+new Date().toISOString().replace(/[:.]/g,'-'));await fs.mkdir(root,{recursive:true});
 await fs.writeFile(root+'/freeze.json',JSON.stringify({date:'2026-11-28',at:new Date().toISOString(),commit:await git(['rev-parse','HEAD']),evaluationKind:'dev',heldout:'NOT_PREPARED',order:data.projects.map(p=>p.project.id),hashes:await hashes(),environment:{node:process.version,platform:process.platform,osRelease:os.release(),dependencies:(await read<{devDependencies:unknown}>('package.json')).devDependencies},modelRequests:0},null,2),{flag:'wx'});await fs.writeFile(pointer,JSON.stringify({root},null,2));console.log(root);
}else if(mode==='--dev'){
 const {root}=await read<{root:string}>(pointer),freeze=await read<{hashes:unknown}>(root+'/freeze.json');assert.deepEqual(await hashes(),freeze.hashes);
 try{for(const p of data.projects){const out=root+'/'+p.project.id;assert.equal(await fs.stat(out).catch(()=>null),null,'Fresh project attempt required');await fs.mkdir(out);await fs.writeFile(root+'/queue.json',JSON.stringify({status:'RUNNING',project:p.project.id}));try{const r=await exec(process.execPath,['--experimental-strip-types','scripts/graph-quality/worker.ts',p.project.id,out],{timeout:180000,windowsHide:true,maxBuffer:1048576});await fs.writeFile(out+'/execution.json',JSON.stringify({status:'COMPLETED',stdout:r.stdout,stderr:r.stderr}));}catch(error){await fs.writeFile(out+'/execution.json',JSON.stringify({status:'INVALID_ATTEMPT',error:String(error)}));throw error;}console.log(p.project.id+' completed');}await fs.writeFile(root+'/queue.json',JSON.stringify({status:'FINISHED'}));}
 catch(error){await fs.writeFile(root+'/queue.json',JSON.stringify({status:'INVALID_ATTEMPT',error:String(error)}));throw error;}
}else throw Error('Only --prepare | --dev supported; heldout is NOT PREPARED');
