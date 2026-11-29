import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ContextEngine} from '../../packages/core/src/index.ts';
import {run} from '../../packages/core/src/process.ts';
import {loadDev} from './validate.ts';
import {collect} from './collect.ts';
import {evaluate} from './evaluate.ts';
const [id,out]=process.argv.slice(2);assert.ok(id&&out);const root=path.resolve(out),data=(await loadDev()).projects.find(p=>p.project.id===id);assert.ok(data);
const workspace=path.join(root,'workspace');assert.equal(await fs.stat(workspace).catch(()=>null),null,'Fresh workspace required');await fs.mkdir(workspace,{recursive:true});
for(const f of data.project.files){const dest=path.resolve(workspace,f.path);assert.ok(dest.startsWith(workspace+path.sep));await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data.sources[f.path]!.text,{flag:'wx'});}
await fs.writeFile(workspace+'/.gitignore','.context-engine/\n',{flag:'wx'});await fs.writeFile(workspace+'/package.json','{"type":"module"}\n',{flag:'wx'});await run('git',['init','--quiet'],workspace);
const config={retrieval:{backend:'hybrid-native'},hybrid:{enableVector:false,enableGraph:true,enableCompression:false,symbolResolution:'scoped'},quality:{profile:'hybrid-quality'}};
const engine=await ContextEngine.open(workspace,{config,sessionId:'graph-quality-dev'});
try{const began=performance.now(),observation=await collect(engine,{id:data.project.id,files:data.project.files});await fs.writeFile(root+'/observation.json',JSON.stringify(observation,null,2));const result=evaluate(data.gold,data.project,observation);await fs.writeFile(root+'/result.json',JSON.stringify({status:'COMPLETED',evaluationKind:'dev',config,elapsedMs:performance.now()-began,result},null,2));console.log(JSON.stringify({project:id,status:'COMPLETED',evaluationKind:'dev'}));}
catch(error){await fs.writeFile(root+'/error.json',JSON.stringify({status:'INVALID_ATTEMPT',error:String(error)}));throw error;}finally{engine.close();}
