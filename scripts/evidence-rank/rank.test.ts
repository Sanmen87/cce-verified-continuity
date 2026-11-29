import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {ContextEngine,EvidenceGraph,type ExplicitTaskContract} from '../../packages/core/src/index.ts';
import {canonical} from '../../packages/core/src/evidence/canonical.ts';
import {fixture} from '../../tests/helpers.ts';
import {retrieve} from './adapters.ts';
import {retrieve as reference} from '../evidence-v11/adapters.ts';
import {pack} from './score.ts';
import {byNativeRank} from './order.ts';

test('seed priority handles subject/object links, duplicates and stable unmatched ties without mutation',()=>{
 const make=(id:string,subject:string|null,object:string|null=null)=>({id,subject:{nativeId:subject},object:object?{nativeId:object}:null,proof:{sha256:'unchanged'},verification:'UNVERIFIED'});
 const rows=[make('scope-z','unknown'),make('scope-b','a'),make('scope-a','unknown-2'),make('scope-y','b'),make('scope-c','a'),make('scope-x',null,'b')],snapshot=structuredClone(rows);
 const ordered=byNativeRank(rows,['b','b','a']);
 assert.deepEqual(ordered.map(c=>c.id),['scope-y','scope-x','scope-b','scope-c','scope-z','scope-a']);assert.deepEqual(rows,snapshot);assert.equal(ordered[0],rows[3]);
 assert.deepEqual(byNativeRank(rows),rows);assert.notEqual(byNativeRank(rows),rows);assert.deepEqual(byNativeRank(rows,['absent']),rows);
});

test('Native rank survives adverse raw claim ordering across four scopes and whole-record budgets',async t=>{
 const corpus=JSON.parse(await fs.readFile('evaluation/evidence-v11/pressure-corpus.json','utf8')) as {files:Record<string,string>;contract:ExplicitTaskContract};
 const scopes=new Set<string>();
 for(let n=0;n<4;n++)await t.test('independent workspace '+(n+1),async child=>{
  const root=await fixture(child);
  for(const [file,text]of Object.entries(corpus.files)){const dest=path.resolve(root,file);assert.ok(dest.startsWith(root+path.sep));await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,text);}
  const engine=await ContextEngine.open(root,{config:{retrieval:{backend:'hybrid-native',topK:20},hybrid:{enableVector:false,enableGraph:true,enableCompression:false,symbolResolution:'scoped',intentPolicy:'relationships',graphStrategy:'selective'},quality:{profile:'hybrid-quality',coverageEnabled:true,selection:'evidence-aware'},lifecycle:{enabled:true,ledgerEnabled:true,recoveryPolicy:'verified-state'}},sessionId:'rank-regression',taskContract:corpus.contract});
  try{scopes.add(engine.workspace.projectId);const graph=EvidenceGraph.open(engine,{experimental:true})!;await graph.rebuild();
   const query={kind:'text' as const,text:'warehouse intake quantity routing audit'},target='source:src/inbound.ts#acceptInbound';
   const native=await reference(engine,graph,'current',query);assert.equal(native.items[0]?.key,target,'Native supplies the relevant seed first');
   const search=graph.search.bind(graph);graph.search=async request=>{const response=await search(request);const ranks=new Map((request?.nativeIds??[]).map((id,i)=>[id,i]));response.claims.sort((a,b)=>(ranks.get(b.subject.nativeId??'')??-1)-(ranks.get(a.subject.nativeId??'')??-1));return response;};
   const old=await reference(engine,graph,'source-aware',query),fixed=await retrieve(engine,graph,'source-aware',query);
   const oldPacked=pack(old.items,4096),fixedPacked=pack(fixed.items,4096);
   assert.equal(oldPacked.items.some(i=>i.key===target),false,'Reference reproduces the historical loss');
   assert.equal(fixed.items[0]?.key,target,'Fixed client must preserve Native rank before packing');
   assert.equal(fixedPacked.items.some(i=>i.key===target),true);assert.ok(Buffer.byteLength(canonical(fixedPacked))<=4096);
   assert.deepEqual(fixed.projectionResponses,old.projectionResponses,'Raw response/order remains untouched');
   assert.deepEqual([...fixed.items].sort((a,b)=>a.key.localeCompare(b.key)),[...old.items].sort((a,b)=>a.key.localeCompare(b.key)),'Ordering cannot change source proofs or authority');
   const tiny=pack(fixed.items,1536);assert.equal(tiny.items.some(i=>i.key===target),false);assert.ok(tiny.omitted>0);assert.ok(Buffer.byteLength(canonical(tiny))<=1536);assert.equal(tiny.completeness,'UNVERIFIED');
   if(n===0){await fs.appendFile(path.join(root,'src/inbound.ts'),'// external edit\n');const stale=await retrieve(engine,graph,'source-aware',query);assert.ok(stale.items.every(i=>i.key!==target||i.freshness!=='CURRENT'));assert.ok(stale.items.every(i=>i.verification==='UNVERIFIED'&&i.satisfaction==='UNKNOWN'));}
  }finally{engine.close();}
 });
 assert.equal(scopes.size,4);
});
