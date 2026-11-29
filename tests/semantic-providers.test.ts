import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {ContextEngine,EvidenceGraph,parseConfig,sha256,NativeSemanticProvider,SemanticProviderRegistry,SEMANTIC_CONTRACT_VERSION,semanticSourceSnapshot} from '../packages/core/src/index.ts';
import type {AnalysisRequest,SemanticCapabilities,SemanticFact,SemanticProvider} from '../packages/core/src/index.ts';
import {fixture} from './helpers.ts';
import {createDefinitionConnector} from '../examples/semantic/definition-connector.ts';
const config={retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false},semantic:{enabled:true}};
const caps:SemanticCapabilities={languages:['python'],definitions:true,references:true,callResolution:true,inheritance:true,bindings:true};
const source={path:'sample.py',text:'def run():\n    return 1\n',sha256:sha256('def run():\n    return 1\n')};
const span={path:source.path,sha256:source.sha256,startLine:1,endLine:2};
const definition:SemanticFact={kind:'DEFINITION',name:'run',entityKind:'function',role:'IMPLEMENTATION',source:span};
const request:AnalysisRequest={contractVersion:SEMANTIC_CONTRACT_VERSION,projectId:sha256('workspace'),sourceSnapshot:semanticSourceSnapshot([source]),sources:[source],analysisConfigSha256:sha256('{}'),limits:{maxFacts:100,maxResultBytes:4096}};
function provider(id:string,analyze:SemanticProvider['analyze']=async()=>({status:'COMPLETE',facts:[definition],diagnostics:[]})):SemanticProvider{return{id,version:'test-v0',analysisFingerprint:sha256('analyzer+options'),capabilities:caps,analyze};}
test('semantic observation is disabled by default and does not invoke supplied providers',async t=>{
 const root=await fixture(t);let calls=0;const engine=await ContextEngine.open(root,{semanticProviders:[provider('custom',async()=>{calls++;throw Error('Not called');})]});
 try{assert.equal(parseConfig().semantic.enabled,false);assert.deepEqual(await engine.observeSemantics({files:['../outside']}),{status:'DISABLED',mode:'observe',providers:[]});assert.equal(calls,0);assert.equal(engine.native,undefined);}finally{engine.close();}
});
test('config enables observe only, validates limits and refuses executable/module paths',()=>{
 for(const semantic of [{mode:'assist'},{providers:['native','native']},{providers:['../connector.js']},{command:'bash'},{maxFacts:0},{timeoutMs:120001}])assert.throws(()=>parseConfig({semantic}));
 assert.deepEqual(parseConfig({semantic:{enabled:true,providers:['native','custom']}}).semantic.providers,['native','custom']);
});
test('registry rejects duplicate/invalid descriptors and snapshots capabilities',async()=>{
 const registry=new SemanticProviderRegistry(),p=provider('custom');registry.register(p);assert.throws(()=>registry.register(p));assert.throws(()=>registry.register({...p,id:'../bad'}));
 const list=registry.list();list[0]!.capabilities.languages=['bad'];assert.deepEqual(registry.list()[0]!.capabilities.languages,['python']);
 const result=await registry.observe('custom',request,1000);assert.equal(result.status,'COMPLETE');assert.equal(result.verification,'UNVERIFIED');assert.equal(result.observation,'INFERRED');assert.equal(result.trusted,false);
});
test('unknown provider, exception and asynchronous timeout stay operational errors without fake UNKNOWN facts',async()=>{
 const registry=new SemanticProviderRegistry();registry.register(provider('crash',async()=>{throw Error('private error text');}));let aborted=false;
 registry.register(provider('slow',async(_r,signal)=>new Promise(resolve=>{signal.addEventListener('abort',()=>{aborted=true;resolve({status:'COMPLETE',facts:[definition],diagnostics:[]});});})));
 assert.equal((await registry.observe('missing',request,100)).status,'UNAVAILABLE');const error=await registry.observe('crash',request,100);assert.equal(error.status,'ERROR');assert.ok(!JSON.stringify(error).includes('private error'));
 const timeout=await registry.observe('slow',request,10);assert.equal(timeout.status,'TIMEOUT');assert.deepEqual(timeout.facts,[]);assert.equal(aborted,true);
});
test('each invocation binds immutable source snapshot, analyzer identity and config digest',async()=>{
 const registry=new SemanticProviderRegistry();let seen:Readonly<AnalysisRequest>|undefined;
 registry.register(provider('custom',async r=>{seen=r;assert.ok(Object.isFrozen(r.sources[0]));assert.throws(()=>{r.sources[0]!.text='mutated';});return{status:'COMPLETE',facts:[definition],diagnostics:[]};}));
 const result=await registry.observe('custom',request,100);assert.equal(seen?.sourceSnapshot,request.sourceSnapshot);assert.equal(result.identity.analysisFingerprint,sha256('analyzer+options'));
 const other=await registry.observe('custom',{...request,analysisConfigSha256:sha256('different options')},100);assert.notEqual(result.identity.analysisConfigSha256,other.identity.analysisConfigSha256);
 assert.throws(()=>semanticSourceSnapshot(null as unknown as AnalysisRequest['sources']));
 await assert.rejects(registry.observe('custom',{...request,sourceSnapshot:sha256('wrong')},100));
});
for(const [name,fact]of [
 ['wrong SHA',{...definition,source:{...span,sha256:sha256('wrong')}}],
 ['outside workspace',{...definition,source:{...span,path:'../sample.py'}}],
 ['outside line range',{...definition,source:{...span,endLine:100}}],
 ['authority promotion',{...definition,verification:'VERIFIED_PASS'}],
 ['resolved without target',{kind:'RELATION',subject:'run',expression:'helper',relation:'CALLS',source:span,target:null,resolution:'STATIC_RESOLVED'}],
]as const)test('provider result rejected: '+name,async()=>{
 const registry=new SemanticProviderRegistry();registry.register(provider('custom',async()=>({status:'COMPLETE',facts:[fact as unknown as SemanticFact],diagnostics:[]})));
 const result=await registry.observe('custom',request,100);assert.equal(result.status,'INVALID');assert.deepEqual(result.facts,[]);
});
test('unsupported capability and result/fact quotas do not become partial success',async()=>{
 for(const p of [provider('too-many',async()=>({status:'COMPLETE',facts:[definition,definition],diagnostics:[]})),{...provider('no-definitions'),capabilities:{...caps,definitions:false}}]){
  const registry=new SemanticProviderRegistry();registry.register(p);assert.equal((await registry.observe(p.id,{...request,limits:{...request.limits,maxFacts:1}},100)).status,'INVALID');
 }
 const registry=new SemanticProviderRegistry();registry.register(provider('too-large',async()=>({status:'COMPLETE',facts:Array.from({length:5},()=>({...definition,name:'x'.repeat(500)})),diagnostics:[]})));
 assert.equal((await registry.observe('too-large',{...request,limits:{maxFacts:100,maxResultBytes:1024}},100)).status,'INVALID');
});
test('Native adapter projects existing facts without changing Native/Evidence generation, authority or retrieval',async t=>{
 const root=await fixture(t),engine=await ContextEngine.open(root,{config});
 try{
  assert.equal((await engine.observeSemantics()).providers[0]!.status,'UNAVAILABLE');
  await engine.reindex();const g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();
  const before={generation:engine.native!.store.generation(),graph:engine.native!.store.graph(),snapshot:g.exportSnapshot(),fingerprint:engine.native!.index.extractorFingerprint()};
  const retrieval=await engine.native!.searchChunks('Deal',{refresh:false,scoringNow:1234567890000});
  const report=await engine.observeSemantics(),result=report.providers[0]!;
  assert.equal(result.status,'PARTIAL');assert.ok(result.diagnostics.some(d=>d.code==='SOURCE_INPUT_OMITTED'));assert.ok(result.facts.some(f=>f.kind==='DEFINITION'&&f.name.endsWith('.Deal')));assert.ok(result.facts.every(f=>f.source.sha256&&f.source.startLine>=1));
  assert.deepEqual({generation:engine.native!.store.generation(),graph:engine.native!.store.graph(),snapshot:g.exportSnapshot(),fingerprint:engine.native!.index.extractorFingerprint()},before);
  assert.deepEqual(await engine.native!.searchChunks('Deal',{refresh:false,scoringNow:1234567890000}),retrieval);
  assert.equal(engine.config.mode,'observe-only');assert.equal(engine.lifecycle,undefined);
 }finally{engine.close();}
});
test('selected external provider can disagree; Native graph never adopts its target',async t=>{
 const root=await fixture(t);let calls=0;
 const custom=provider('custom',async r=>{calls++;const s=r.sources.find(s=>s.path==='crm/models.py')!;return{status:'COMPLETE',facts:[{kind:'RELATION',subject:'Deal',expression:'invented',relation:'CALLS',source:{path:s.path,sha256:s.sha256,startLine:1,endLine:3},target:{path:s.path,sha256:s.sha256,startLine:5,endLine:6},resolution:'STATIC_RESOLVED'}],diagnostics:[]};});
 const engine=await ContextEngine.open(root,{config:{...config,semantic:{enabled:true,providers:['custom','not-installed','native']}},semanticProviders:[custom]});
 try{await engine.reindex();const before=engine.native!.store.graph(),generation=engine.native!.store.generation(),report=await engine.observeSemantics();assert.deepEqual(report.providers.map(p=>p.status),['PARTIAL','UNAVAILABLE','PARTIAL']);assert.equal(calls,1);assert.deepEqual(engine.native!.store.graph(),before);assert.equal(engine.native!.store.generation(),generation);}
 finally{engine.close();}
});
test('Native source closure changes and old runtime identity are explicit unavailable states',async t=>{
 const root=await fixture(t),engine=await ContextEngine.open(root,{config});
 try{
  await engine.reindex();let r=await engine.observeSemantics({files:['crm/models.py']});assert.equal(r.providers[0]!.status,'UNAVAILABLE');
  engine.native!.store.setMeta('fingerprint',sha256('old runtime'));r=await engine.observeSemantics();assert.equal(r.providers[0]!.diagnostics[0]!.code,'NATIVE_INDEX_IDENTITY_MISMATCH');
  await engine.reindex();await writeFile(path.join(root,'new.py'),'class Added: pass\n');r=await engine.observeSemantics();assert.equal(r.providers[0]!.diagnostics[0]!.code,'NATIVE_SOURCE_CLOSURE_NOT_CURRENT');
 }finally{engine.close();}
});
test('source edit while provider runs discards its facts as STALE',async t=>{
 const root=await fixture(t),engine=await ContextEngine.open(root,{config:{...config,semantic:{enabled:true,providers:['edit']}},semanticProviders:[provider('edit',async r=>{const s=r.sources.find(s=>s.path==='crm/models.py')!;await writeFile(path.join(root,s.path),s.text+'# changed\n');return{status:'COMPLETE',facts:[],diagnostics:[]};})]});
 try{const result=(await engine.observeSemantics()).providers[0]!;assert.equal(result.status,'STALE');assert.deepEqual(result.facts,[]);}finally{engine.close();}
});
test('workspace paths, ignored/secret sources and byte caps are checked before provider invocation',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'sensitive.py'),"api_key = 'sk-abcdefghijklmnopqrstuv'\n");let calls=0;
 const engine=await ContextEngine.open(root,{config:{...config,semantic:{enabled:true,providers:['custom'],maxSourceBytes:1024}},semanticProviders:[provider('custom',async()=>{calls++;return{status:'COMPLETE',facts:[],diagnostics:[]};})]});
 try{
  for(const files of [['../outside'],['.env'],['ignored.py'],['sensitive.py']])await assert.rejects(engine.observeSemantics({files}));
  await writeFile(path.join(root,'large.py'),'# '+ 'x'.repeat(1100));await assert.rejects(engine.observeSemantics({files:['large.py']}));assert.equal(calls,0);
 }finally{engine.close();}
});
test('Native adapter rejects a request bound to a different workspace',async t=>{
 const root=await fixture(t),engine=await ContextEngine.open(root,{config});
 try{await engine.reindex();const result=await new NativeSemanticProvider(engine).analyze(request,new AbortController().signal);assert.equal(result.status,'UNAVAILABLE');assert.equal(result.diagnostics[0]!.code,'WORKSPACE_MISMATCH');}
 finally{engine.close();}
});
test('new inventory entry during default analysis invalidates successful observations',async t=>{
 const root=await fixture(t),engine=await ContextEngine.open(root,{config:{...config,semantic:{enabled:true,providers:['add']}},semanticProviders:[provider('add',async()=>{await writeFile(path.join(root,'added.py'),'class Added: pass\n');return{status:'COMPLETE',facts:[],diagnostics:[]};})]});
 try{assert.equal((await engine.observeSemantics()).providers[0]!.status,'STALE');}finally{engine.close();}
});
test('documented definition connector preserves unknown body role and supports trusted client injection',async()=>{
 let called=false;const connector=createDefinitionConnector({id:'my-definitions',version:'analyzer-1',optionsSha256:sha256('{}'),async definitions(r,signal){called=true;assert.equal(signal.aborted,false);const s=r.sources[0]!;return[{name:'run',kind:'function',path:s.path,sha256:s.sha256,startLine:1,endLine:2}];}});
 const registry=new SemanticProviderRegistry();registry.register(connector);const result=await registry.observe('my-definitions',request,100);assert.equal(called,true);assert.equal(result.status,'COMPLETE');assert.equal(result.facts[0]?.kind,'DEFINITION');if(result.facts[0]?.kind==='DEFINITION')assert.equal(result.facts[0].role,'UNKNOWN');
});
