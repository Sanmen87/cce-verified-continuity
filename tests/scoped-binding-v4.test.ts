import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAdapters} from '../packages/core/src/native/defaults.ts';
import {buildGraph} from '../packages/core/src/native/graph.ts';
import {sha256} from '../packages/core/src/workspace.ts';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {ContextEngine,EvidenceGraph} from '../packages/core/src/index.ts';
import {canonical,digest} from '../packages/core/src/evidence/canonical.ts';
import {gitSnapshot} from '../packages/core/src/git.ts';
import {fixture} from './helpers.ts';
import type {CodeChunk} from '../packages/core/src/native/contracts.ts';

async function graph(sources:Record<string,string>,scoped=true){
 const registry=defaultAdapters(scoped),chunks:CodeChunk[]=[];
 for(const [file,text]of Object.entries(sources)){
  const parsed=await registry.language(file).parse(file,text,sha256(text));
  assert.deepEqual(parsed.diagnostics,[]);chunks.push(...parsed.chunks);
 }
 const g=buildGraph(chunks,p=>registry.language(p),[],{resolution:scoped?'scoped':'legacy'});
 return{chunks,call(caller:string,expression:string){
  const edges=g.edges.filter(e=>e.relation==='CALLS'&&chunks.find(c=>c.id===e.source)?.qualifiedName===caller&&(e.metadata.expression===expression||(e.metadata.expressions as string[]|undefined)?.includes(expression)));
  assert.equal(edges.length,1,caller+': '+expression);return g.nodes.find(n=>n.id===edges[0]!.target)!;
 }};
}
for(const [name,source]of [
 ['tuple','def target(bundle):\n    target, label = bundle\n    return target()\n'],
 ['loop','def target(actions):\n    for target in actions:\n        return target()\n'],
]as const)test('Python AST binding blocks false recursion: '+name,async()=>{
 const g=await graph({'binding.py':source});assert.equal(g.call('binding.target','target').kind,'unresolved');
});
for(const [name,source]of [
 ['array','function target(bundle:any){ const [target] = bundle; return target(); }'],
 ['parameter','function target({target}:any){ return target(); }'],
]as const)test('TypeScript AST binding blocks false recursion: '+name,async()=>{
 const g=await graph({'binding.ts':source});assert.equal(g.call('binding.target','target').kind,'unresolved');
});
test('own member cannot supply an instance target to a Python staticmethod argument',async()=>{
 const g=await graph({'binding.py':'class Owner:\n    def known(self): return 1\n    @staticmethod\n    def external(self): return self.known()\n'});
 assert.equal(g.call('binding.Owner.external','self.known').kind,'unresolved');
});
test('calling the result of a Python property is not a call to its getter implementation',async()=>{
 const g=await graph({'binding.py':'class Owner:\n    @property\n    def handler(self): return callback\n    def direct(self): return self.handler()\n'});
 assert.equal(g.call('binding.Owner.direct','self.handler').kind,'unresolved');
});
const base='export class Parent { calculate(){ return 1; } }\nexport function fn(){ return 1; }';
for(const declaration of [
 "import type {Parent as TypeOnly} from './base';",
 "import {type Parent as TypeOnly} from './base';",
 "import type * as ns from './base';",
]as const)test('type-only import cannot supply a runtime base: '+declaration,async()=>{
 const name=declaration.includes('ns')?'ns.Parent':'TypeOnly';
 const g=await graph({'base.ts':base,'binding.ts':declaration+'\nclass Broken extends '+name+' { run(){ return this.calculate(); } }'});
 assert.equal(g.call('binding.Broken.run','this.calculate').kind,'unresolved');
});
for(const declaration of [
 "export type {Parent} from './base';",
 "export {type Parent} from './base';",
]as const)test('type-only re-export cannot regain a value binding: '+declaration,async()=>{
 const g=await graph({'base.ts':base,'facade.ts':declaration,'binding.ts':"import {Parent} from './facade';\nclass Broken extends Parent { run(){ return this.calculate(); } }"});
 assert.equal(g.call('binding.Broken.run','this.calculate').kind,'unresolved');
});
test('binding names exclude keys, default expressions and annotations; nested scopes stay separate',async()=>{
 const g=await graph({'binding.ts':`function target({key: alias = fallback, ...rest}: Shape, [first, ...tail]: Fns){
 const {other: renamed, shorthand, defaulted = value} = bundle;
 function inner(){ const [target] = bundle; return target(); }
 return target();
}`});
 const outer=g.chunks.find(c=>c.qualifiedName==='binding.target')!;
 assert.deepEqual(outer.metadata.parameterNames,['alias','rest','first','tail']);
 assert.deepEqual(outer.metadata.localNames,['renamed','shorthand','defaulted']);
 assert.equal(g.call('binding.target','target').name,'binding.target');
 assert.equal(g.call('binding.target.inner','target').kind,'unresolved');
});
test('Python typed parameters, unpacking, splats and loop bindings are AST facts',async()=>{
 const g=await graph({'binding.py':'def target(item: Thing, *args, **kwargs):\n    [self, *rest] = bundle\n    for left, right in pairs:\n        pass\n    return target()\n'});
 const fn=g.chunks.find(c=>c.qualifiedName==='binding.target')!;
 assert.deepEqual(fn.metadata.parameterNames,['item','args','kwargs']);
 assert.deepEqual(fn.metadata.localNames,['self','rest','left','right']);
 assert.equal(g.call('binding.target','target').name,'binding.target');
});
test('ordinary instance calls, real recursion and value imports keep their targets',async()=>{
 const g=await graph({'binding.py':'class Owner:\n    def known(self): return 1\n    def run(self): return self.known()\ndef real(n): return real(n-1)\n',
  'base.ts':base,'value.ts':"import {Parent, type Missing} from './base';\nclass Child extends Parent { run(){ return this.calculate(); } }\nfunction real(n:number){ return real(n-1); }"});
 for(const [caller,expression,want]of [['binding.Owner.run','self.known','binding.Owner.known'],['binding.real','real','binding.real'],['value.real','real','value.real'],['value.Child.run','this.calculate','base.Parent.calculate']]){
  assert.equal(g.call(caller!,expression!).name,want);
 }
});
test('TS static this and accessor return values do not become own instance method calls',async()=>{
 const g=await graph({'binding.ts':'class Owner { known(){ return 1; } static external(){ return this.known(); } get handler(){return callback;} direct(){ return this.handler(); } }'});
 for(const [caller,expr]of [['binding.Owner.external','this.known'],['binding.Owner.direct','this.handler']])assert.equal(g.call(caller!,expr!).kind,'unresolved');
});
test('unsupported export-type-star syntax reports text fallback and emits no AST claims',async()=>{
 const text="export type * from './base';",adapter=defaultAdapters(true).language('facade.ts'),parsed=await adapter.parse('facade.ts',text,sha256(text));
 assert.deepEqual(parsed.diagnostics,['Syntax errors: text fallback; AST links unavailable']);
 assert.ok(parsed.chunks.every(c=>c.metadata.fallback===true&&c.syntax.calls.length===0&&!c.metadata.exportBindings));
});
test('legacy adapters keep their parser identities and import representation',async()=>{
 for(const file of ['binding.py','binding.ts']){
  const legacy=defaultAdapters(false).language(file),scoped=defaultAdapters(true).language(file);
  assert.ok(!legacy.version.includes('bindings-'));assert.ok(scoped.version.endsWith('bindings-v2'));
 }
 const text="import type {Parent} from './base';",legacy=await defaultAdapters(false).language('binding.ts').parse('binding.ts',text,sha256(text));
 assert.ok(legacy.chunks.every(c=>!c.metadata.parameterNames&&!c.metadata.localNames));
 assert.ok(legacy.chunks.flatMap(c=>c.syntax.imports).every(i=>i.typeOnly===undefined));
});
test('v3 parser facts and cached unsafe recursion are invalidated without changing source SHA',async t=>{
 const root=await fixture(t),text='def unpack(bundle):\n    unpack, label = bundle\n    return unpack()\n';
 await writeFile(path.join(root,'binding.py'),text);
 const config={retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false}};
 let engine=await ContextEngine.open(root,{config}),generation='';
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();
  const oldParser=sha256(JSON.stringify([...native.index.registry.languages,...native.index.registry.frameworks].map(a=>[a.id,a.version.replace('/scoped-bindings-v2','/scoped-bindings-v1').replace('/export-bindings-v2','/export-bindings-v1')]).sort()));
  assert.notEqual(oldParser,native.index.registry.fingerprint());
  const oldExtractor=sha256(JSON.stringify([oldParser,'scoped-resolver-v3']));
  const snapshot=g.exportSnapshot()!.semantic;snapshot.extractorFingerprint=oldExtractor;
  const key=digest(snapshot.scope),id=digest(snapshot),db=native.store.db;
  db.prepare('INSERT OR IGNORE INTO evidence_v1_snapshots(scope,id,payload) VALUES(?,?,?)').run(key,id,canonical(snapshot));
  db.prepare('UPDATE evidence_v1_heads SET id=? WHERE scope=?').run(id,key);
  const stored=native.store.graph(),caller=native.store.chunks().find(c=>c.qualifiedName==='binding.unpack')!,edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS')!;
  edge.target=caller.id;edge.metadata.resolution='recursive-function';
  delete caller.metadata.localNames;if(caller.baseMetadata)delete caller.baseMetadata.localNames;
  caller.parserVersion=caller.parserVersion.replace('/scoped-bindings-v2','/scoped-bindings-v1');
  const git=await gitSnapshot(engine.workspace,engine.config.storage.stateDir),options=native.index.options;
  const fp=sha256(JSON.stringify([oldExtractor,options.embedding?.id??null,options.embedding?.dimension??0,options.enableGraph,git.git.head,native.index.frameworks.map(f=>[f.id,f.version])]));
  native.store.transaction(()=>{db.prepare('UPDATE native_chunks SET payload=? WHERE id=?').run(JSON.stringify(caller),caller.id);native.store.replaceGraph(stored.nodes,stored.edges);native.store.setMeta('fingerprint',fp);});
  generation=native.store.generation();
 }finally{engine.close();}
 engine=await ContextEngine.open(root,{config});
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!,before=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});
  assert.ok(before.claims.length);assert.ok(before.claims.every(c=>c.freshness==='STALE'&&c.reasons.includes('EXTRACTOR_CHANGED_REVALIDATE')));
  assert.equal((await native.index.refresh()).invalidated,true);assert.notEqual(native.store.generation(),generation);
  const caller=native.store.chunks().find(c=>c.qualifiedName==='binding.unpack')!,stored=native.store.graph(),edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS')!;
  assert.equal(caller.fileHash,sha256(text));assert.ok(caller.parserVersion.endsWith('/scoped-bindings-v2'));assert.deepEqual(caller.metadata.localNames,['unpack','label']);
  assert.equal(stored.nodes.find(n=>n.id===edge.target)?.kind,'unresolved');await g.rebuild();
  const after=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536}),claim=after.claims.find(c=>c.subject.label.endsWith('binding.unpack')&&c.literal?.startsWith('CALLS:'));
  assert.ok(claim);assert.equal(claim.object,null);assert.equal(claim.freshness,'CURRENT');assert.equal(claim.verification,'UNVERIFIED');
 }finally{engine.close();}
});
