// Producer-only worker: source plan contains no gold labels, expected targets or metric thresholds.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {ContextEngine,EvidenceGraph} from '../../packages/core/src/index.ts';
import {run} from '../../packages/core/src/process.ts';
import {collect} from '../graph-quality/collect.ts';
import type {File,Observation} from './model.ts';
import type {Claim,SearchResult} from '../../packages/core/src/evidence/contracts.ts';
import {installState} from './io.ts';

const [out]=process.argv.slice(2);assert.ok(out);const root=path.resolve(out),plan=JSON.parse(await fs.readFile(root+'/source-plan.json','utf8')) as {id:string;base:string;stages:{id:string;files:File[]}[]};
const workspace=root+'/workspace';assert.equal(await fs.stat(workspace).catch(()=>null),null);await fs.mkdir(workspace);await fs.writeFile(workspace+'/.gitignore','.context-engine/\n');await fs.writeFile(workspace+'/package.json','{"type":"module"}\n');await run('git',['init','--quiet'],workspace);
const config={retrieval:{backend:'hybrid-native'},hybrid:{enableVector:false,enableGraph:true,enableCompression:false,symbolResolution:'scoped'},quality:{profile:'hybrid-quality'}};
const engine=await ContextEngine.open(workspace,{config,sessionId:'graph-adversarial'}),graph=EvidenceGraph.open(engine,{experimental:true})!;
const write=async(name:string,value:unknown)=>fs.writeFile(root+'/'+name,JSON.stringify(value,null,2));
async function pages(){const result:SearchResult[]=[];let cursor:string|undefined;for(let i=0;i<32;i++){const page=await graph.search({limit:50,maxBytes:65536,...(cursor?{cursor}:{})});result.push(page);if(!page.nextCursor){assert.equal(page.truncated,false,'Incomplete temporal query');return result;}cursor=page.nextCursor;}throw Error('Temporal query page cap');}
let previous:File[]=[],old:Observation|null=null;
try{
 for(const stage of plan.stages){
  const began=performance.now();await fs.mkdir(root+'/'+stage.id);await installState(workspace,previous,stage.files,plan.base);
  const generationBefore=engine.native!.store.generation(),before=old?await pages():null;assert.equal(engine.native!.store.generation(),generationBefore,'Pre-refresh query unexpectedly refreshed Native');await write(stage.id+'/before-query.json',{generation:generationBefore,pages:before});
  const observation=await collect(engine,{id:plan.id,files:stage.files});await write(stage.id+'/observation.json',observation);
  await write(stage.id+'/after-query.json',{pages:await pages()});
  const claims:Claim[]=old?.projection.semantic.claims.filter(c=>['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL'].includes(c.predicate)||c.literal?.startsWith('CALLS:'))??[];
  await write(stage.id+'/history.json',claims.map(c=>({claimId:c.id,logicalId:c.logicalId,...graph.timeline(c.logicalId)})));
  await write(stage.id+'/execution.json',{status:'COMPLETED',elapsedMs:performance.now()-began,config,sourceFiles:stage.files.map(f=>({path:f.path,sha256:f.sha256}))});previous=stage.files;old=observation;
 }
 await write('producer.json',{status:'COMPLETED',stages:plan.stages.map(s=>s.id),config});
}catch(error){await write('producer.json',{status:'PRODUCER_OR_HARNESS_ERROR',error:String(error)});throw error;}finally{engine.close();}
