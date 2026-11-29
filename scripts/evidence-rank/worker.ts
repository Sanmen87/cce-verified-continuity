import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
import {ContextEngine,EvidenceGraph,sha256,type ApprovedCheck,type ExplicitTaskContract} from '../../packages/core/src/index.ts';
import {run} from '../../packages/core/src/process.ts';
import {retrieve} from './adapters.ts';import {grade,pack} from './score.ts';import type {Arm,Phase,Query,SourceGold,Truth} from './model.ts';
const read=async(p:string)=>JSON.parse(await fs.readFile(p,'utf8')) as unknown;
const arm=process.argv[2] as Arm,split=process.argv[3],root=path.resolve(process.argv[4]!),dataset=process.argv[5]??'regression';assert.ok(['current','combined','projection','source-aware'].includes(arm));assert.ok(split==='dev'||split==='heldout');assert.ok(['regression','pressure'].includes(dataset));
const corpus=await read(dataset==='regression'?'evaluation/evidence-v1/corpus.json':'evaluation/evidence-v11/pressure-corpus.json') as {files:Record<string,string>;contract:ExplicitTaskContract;sourceGold:SourceGold[];extraSupportedKeys?:string[]},queries=(await read(dataset==='regression'?'evaluation/evidence-v1/queries.json':'evaluation/evidence-v11/pressure-queries.json') as Query[]).filter(q=>q.split===split);
await fs.mkdir(root,{recursive:true});const workspace=path.join(root,'workspace');assert.equal(await fs.stat(workspace).catch(()=>null),null);await fs.mkdir(workspace);
for(const [file,text]of Object.entries(corpus.files)){assert.ok(!file.includes('..')&&!path.isAbsolute(file));const dest=path.resolve(workspace,file);assert.ok(dest.startsWith(workspace+path.sep));await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,text,{flag:'wx'});}
await run('git',['init','--quiet'],workspace);
const config={retrieval:{backend:'hybrid-native',topK:20},hybrid:{enableVector:false,enableGraph:true,enableCompression:false,symbolResolution:'scoped',intentPolicy:'relationships',graphStrategy:'selective'},quality:{profile:'hybrid-quality',coverageEnabled:true,selection:'evidence-aware'},lifecycle:{enabled:true,ledgerEnabled:true,recoveryPolicy:'verified-state'}};
const checks:ApprovedCheck[]=[{id:'shipment-public',type:'unit-test',source:'frozen-numeric-only-shipment-case',execute:async()=>({exitCode:0,diagnostic:await run(process.execPath,['--experimental-strip-types','check.mjs'],workspace),executionId:'numeric-case-executed'})}];
const open=()=>ContextEngine.open(workspace,{config,sessionId:'evidence-offline',taskContract:corpus.contract,verificationChecks:checks});
let engine=await open(),graph:EvidenceGraph|null=null,readCount=0,phase:Phase='fresh';
const instrument=()=>{const original=engine.workspace.read.bind(engine.workspace);engine.workspace.read=async(...args)=>{readCount++;return original(...args);};};instrument();
const began=performance.now(),setupAt=performance.now();await engine.native!.index.refresh();await engine.lifecycle!.runApprovedCheck('shipment-public');const nativeSetupMs=performance.now()-setupAt;
const buildAt=performance.now();if(arm!=='current'){graph=EvidenceGraph.open(engine,{experimental:true})!;await graph.rebuild();}const projectionBuildMs=performance.now()-buildAt;
const supportedKeys=[...corpus.sourceGold.map(s=>'source:'+s.path+'#'+s.symbol),...(corpus.extraSupportedKeys??['call:src/billing.ts#invoiceQuantity#normalizeUnits','call:src/parcels.py#validate_parcel_count#normalize_count','relation:src/parcels.py#validate_parcel_count#src/numbers.py#normalize_count','requirement:shipment-types#src/billing.ts#invoiceQuantity','requirement:parcel-types#src/parcels.py#validate_parcel_count','check:shipment-public'])];
async function truth():Promise<Truth>{
  const files:Truth['files']={};for(const p of corpus.sourceGold.map(s=>s.path))try{const text=await fs.readFile(path.join(workspace,p),'utf8');files[p]={text,sha256:sha256(text)};}catch{}
  const rows=engine.lifecycle!.ledger.list(engine.sessionId,engine.lifecycle!.branchId,{limit:1024}),event=rows.find(e=>e.kind==='TEST_EXECUTED');let historyAvailable=false;if(event)try{await engine.lifecycle!.ledger.original(engine.sessionId,engine.lifecycle!.branchId,event.id);historyAvailable=true;}catch{}
  const live=Object.fromEntries(engine.quality!.tracker!.inspectReceipts(await engine.quality!.binding()).map(r=>[r.id,{status:r.status,freshness:r.freshness,checkId:r.checkId,requirementIds:r.requirementIds}]));return{sources:corpus.sourceGold,supportedKeys,files,live,historyAvailable};
}
const order:Phase[]=['fresh','edited','restarted','missing-source','missing-original'],rows:unknown[]=[],samples:number[]=[];
try{
 for(const q of queries){
  while(order.indexOf(phase)<order.indexOf(q.phase)){
   phase=order[order.indexOf(phase)+1]!;
   if(phase==='edited')await fs.appendFile(path.join(workspace,'src/billing.ts'),'// external edit after approved PASS\n');
   if(phase==='restarted'){engine.close();engine=await open();instrument();graph=arm==='current'?null:EvidenceGraph.open(engine,{experimental:true});}
   if(phase==='missing-source')await fs.unlink(path.join(workspace,'src/parcels.py'));
   if(phase==='missing-original'){const event=engine.lifecycle!.ledger.list(engine.sessionId,engine.lifecycle!.branchId,{limit:1024}).find(e=>e.kind==='TEST_EXECUTED')!;assert.match(event.blobSha256,/^[a-f0-9]{64}$/);const file=path.resolve(workspace,'.context-engine/lifecycle/blobs',event.blobSha256);assert.ok(file.startsWith(workspace+path.sep));await fs.unlink(file);}
  }
  readCount=0;const at=performance.now(),input={kind:q.kind,text:q.text,...(q.path?{path:q.path}:{})},reply=await retrieve(engine,graph,arm,input),latencyMs=performance.now()-at,reads=readCount;const t=await truth();samples.push(process.memoryUsage().rss);
  for(const budget of [4096,1536]){const packed=pack(reply.items,budget),score=grade(q,packed,t);rows.push({query:q.id,phase:q.phase,arm,budget,...score,latencyMs,sourceReads:reads,rawBytes:reply.rawBytes,candidateCount:reply.items.length,warnings:reply.warnings,packed,truth:t,projectionResponses:reply.projectionResponses??[],nativeSeedIds:reply.nativeSeedIds??[],candidates:reply.items});}
  await fs.writeFile(path.join(root,'progress.json'),JSON.stringify({arm,split,query:q.id,completed:rows.length/2,total:queries.length,elapsedMs:performance.now()-began}));
 }
 const db=engine.native!.store,projectionLogicalBytes=arm==='current'?0:Number(db.db.prepare('SELECT coalesce(sum(length(CAST(payload AS BLOB))),0) n FROM evidence_v1_snapshots').get()?.n??0),disk:Record<string,number>={};for(const f of ['hybrid.db','hybrid.db-wal','hybrid.db-shm'])disk[f]=await fs.stat(path.join(workspace,'.context-engine',f)).then(s=>s.size).catch(()=>0);
 await fs.writeFile(path.join(root,'result.json'),JSON.stringify({status:'COMPLETED',arm,split:split==='dev'?'dev':'regression',sourceQuerySplit:split,evaluationKind:'spent-regression',dataset,config,nativeSetupMs,projectionBuildMs,projectionLogicalBytes,disk,sampledRssMax:Math.max(...samples),elapsedMs:performance.now()-began,rows},null,2));console.log(JSON.stringify({status:'COMPLETED',arm,dataset,evaluationKind:'spent-regression',queries:queries.length}));
}catch(e){await fs.writeFile(path.join(root,'error.json'),JSON.stringify({error:String(e),phase,completed:rows.length/2},null,2));throw e;}finally{engine.close();}
