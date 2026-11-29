import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {defaultAdapters} from '../packages/core/src/native/defaults.ts';
import {buildGraph} from '../packages/core/src/native/graph.ts';
import {ContextEngine,EvidenceGraph,sha256} from '../packages/core/src/index.ts';
import {canonical,digest} from '../packages/core/src/evidence/canonical.ts';
import {gitSnapshot} from '../packages/core/src/git.ts';
import type {CodeChunk} from '../packages/core/src/native/contracts.ts';
import {fixture} from './helpers.ts';

async function parse(sources:Record<string,string>,scoped=true){
 const registry=defaultAdapters(scoped),chunks:CodeChunk[]=[];
 for(const [p,s]of Object.entries(sources)){const parsed=await registry.language(p).parse(p,s,sha256(s));assert.deepEqual(parsed.diagnostics,[]);chunks.push(...parsed.chunks);}
 return{registry,chunks};
}
function inspect(data:Awaited<ReturnType<typeof parse>>){
 const g=buildGraph(data.chunks,p=>data.registry.language(p),[],{resolution:'scoped'});
 return{...data,...g,call(caller:string,expression:string){
  const rows=g.edges.filter(e=>e.relation==='CALLS'&&data.chunks.find(c=>c.id===e.source)?.qualifiedName===caller&&(e.metadata.expression===expression||(e.metadata.expressions as string[]|undefined)?.includes(expression)));
  assert.equal(rows.length,1,caller+': '+expression);const node=g.nodes.find(n=>n.id===rows[0]!.target)!;
  return{node,chunk:data.chunks.find(c=>c.id===node.id)};
 }};
}
const modifiers='class Base { protected helper(){return 1;} public execute(){return 2;} }\nclass Child extends Base { run(){return this.helper()+super.execute();} public relay(){return this.helper();} }';
test('public/protected AST facts recover all three inherited/super modifier misses',async()=>{
 const g=inspect(await parse({'methods.ts':modifiers}));
 for(const [caller,expr,want]of [['methods.Child.run','this.helper','methods.Base.helper'],['methods.Child.run','super.execute','methods.Base.execute'],['methods.Child.relay','this.helper','methods.Base.helper']])assert.equal(g.call(caller!,expr!).node.name,want);
});
test('ordinary public instance override wins, explicit super still chooses its base',async()=>{
 const g=inspect(await parse({'methods.ts':'class Base { public helper(){return 1;} }\nclass Child extends Base { public helper(){return 2;} public run(){return this.helper()+super.helper();} }'}));
 assert.equal(g.call('methods.Child.run','this.helper').node.name,'methods.Child.helper');assert.equal(g.call('methods.Child.run','super.helper').node.name,'methods.Base.helper');
});
test('TS parser classifies method kind, visibility and body independently of signature text',async()=>{
 const {chunks}=await parse({'methods.ts':'abstract class Base { public normal(){} protected other(){} private hidden(){} static external(){} get value(){return callback;} set value(x:any){} abstract missing():number; constructor(){} [key](){} *gen(){} }'});
 const facts=(name:string)=>chunks.find(c=>c.name===name)?.callable;
 assert.deepEqual(facts('normal'),{kind:'INSTANCE_METHOD',role:'IMPLEMENTATION',visibility:'PUBLIC',overloadSignature:false});
 assert.equal(facts('other')?.visibility,'PROTECTED');assert.equal(facts('hidden')?.visibility,'PRIVATE');assert.equal(facts('external')?.kind,'STATIC_METHOD');
 assert.deepEqual(chunks.filter(c=>c.name==='value').map(c=>c.callable?.kind),['GETTER','SETTER']);
 assert.equal(facts('missing')?.role,'DECLARATION_ONLY');assert.equal(facts('constructor')?.kind,'CONSTRUCTOR');assert.equal(facts('[key]')?.kind,'UNKNOWN');assert.equal(facts('gen')?.kind,'UNKNOWN');
});
test('Python receiver/descriptor classification remains explicit and conservative',async()=>{
 const {chunks}=await parse({'methods.py':'class Owner:\n    def normal(self): return 1\n    @staticmethod\n    def external(self): return 2\n    @classmethod\n    def build(cls): return 3\n    @property\n    def value(self): return callback\n    @value.setter\n    def value(self, incoming): pass\n    @replace\n    def custom(self): return 4\n'});
 assert.deepEqual(chunks.filter(c=>c.kind==='method').map(c=>c.callable?.kind),['INSTANCE_METHOD','STATIC_METHOD','CLASS_METHOD','GETTER','SETTER','UNKNOWN']);
});
test('resolver consumes parser facts, never a replacement header regex; missing facts abstain',async()=>{
 const data=await parse({'methods.ts':modifiers}),method=data.chunks.find(c=>c.qualifiedName==='methods.Base.helper')!;
 method.signature='static get misleading(): any';assert.equal(inspect(data).call('methods.Child.run','this.helper').node.name,'methods.Base.helper');
 delete method.callable;assert.equal(inspect(data).call('methods.Child.run','this.helper').node.kind,'unresolved');
});
const overloads='export function adapt(x:string):string;\nexport function adapt(x:number):number;\nexport function adapt(x:any){return x;}\nexport function run(){return adapt(1);}';
test('overload signatures are extracted as declarations and CALLS selects the unique body',async()=>{
 const g=inspect(await parse({'overloads.ts':overloads})),rows=g.chunks.filter(c=>c.name==='adapt');
 assert.equal(rows.length,3);assert.deepEqual(rows.map(c=>c.callable?.role),['DECLARATION_ONLY','DECLARATION_ONLY','IMPLEMENTATION']);
 assert.deepEqual(rows.map(c=>c.callable?.overloadSignature),[true,true,false]);
 assert.equal(g.call('overloads.run','adapt').chunk?.definitionStartLine,3);
});
test('exported overload group survives value import, alias and re-export',async()=>{
 const g=inspect(await parse({'overloads.ts':overloads,'facade.ts':"export {adapt as convert} from './overloads';",'app.ts':"import {convert as handle} from './facade';\nexport function run(){return handle(1);}"}));
 const target=g.call('app.run','handle').chunk;assert.equal(target?.path,'overloads.ts');assert.equal(target?.definitionStartLine,3);
});
test('overload methods resolve to implementation for own, inherited and super calls',async()=>{
 const g=inspect(await parse({'methods.ts':'class Base {\n public adapt(x:string):string;\n public adapt(x:number):number;\n public adapt(x:any){return x;}\n run(){return this.adapt(1);}\n}\nclass Child extends Base { public run(){return this.adapt(1)+super.adapt(2);} }'}));
 for(const [caller,expr]of [['methods.Base.run','this.adapt'],['methods.Child.run','this.adapt'],['methods.Child.run','super.adapt']])assert.equal(g.call(caller!,expr!).chunk?.definitionStartLine,4);
});
test('declaration-only functions and method signatures never become implementation targets',async()=>{
 const g=inspect(await parse({'decl.ts':'declare function external(x:number):number;\nfunction run(){return external(1);}\nabstract class Base { abstract helper():number; }\nclass Child extends Base { run(){return this.helper()+super.helper();} }'}));
 assert.equal(g.call('decl.run','external').node.kind,'unresolved');for(const expr of ['this.helper','super.helper'])assert.equal(g.call('decl.Child.run',expr).node.kind,'unresolved');
});
test('multiple bodies and incompatible overload groups remain UNKNOWN',async()=>{
 const g=inspect(await parse({'ambiguous.ts':'function adapt(x:string):string;\nfunction adapt(x:any){return x;}\nfunction adapt(x:any){return x+1;}\nfunction run(){return adapt(1);}\nclass Base { static helper(x:string):string; public helper(x:any){return x;} }\nclass Child extends Base { run(){return this.helper(1);} }'}));
 assert.equal(g.call('ambiguous.run','adapt').node.kind,'unresolved');assert.equal(g.call('ambiguous.Child.run','this.helper').node.kind,'unresolved');
});
test('public modifier does not turn static, accessor, private or abstract bases into inherited methods',async()=>{
 const g=inspect(await parse({'negative.ts':'class StaticBase { public static helper(){return 1;} }\nclass FromStatic extends StaticBase { public run(){return this.helper()+super.helper();} }\nclass GetterBase { public get helper(){return callback;} }\nclass FromGetter extends GetterBase { public run(){return this.helper();} }\nclass PrivateBase { private helper(){return 1;} }\nclass FromPrivate extends PrivateBase { public run(){return this.helper();} }'}));
 for(const [caller,expr]of [['negative.FromStatic.run','this.helper'],['negative.FromStatic.run','super.helper'],['negative.FromGetter.run','this.helper'],['negative.FromPrivate.run','this.helper']])assert.equal(g.call(caller!,expr!).node.kind,'unresolved');
});
test('type-only overload imports remain UNKNOWN and legacy extraction stays unchanged',async()=>{
 const g=inspect(await parse({'overloads.ts':overloads,'app.ts':"import type {adapt} from './overloads';\nfunction run(){return adapt(1);}"}));assert.equal(g.call('app.run','adapt').node.kind,'unresolved');
 const legacy=await parse({'overloads.ts':overloads},false);assert.equal(legacy.chunks.filter(c=>c.name==='adapt').length,1);assert.ok(legacy.chunks.every(c=>c.callable===undefined));assert.ok(legacy.registry.languages.every(a=>!a.version.includes('callable-facts')));
});
test('v4 UNKNOWN and parser snapshot become stale; refresh re-extracts method facts at unchanged source SHA',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'methods.ts'),modifiers);const config={retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false}};
 let engine=await ContextEngine.open(root,{config}),generation='';
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();
  const oldParser=sha256(JSON.stringify([...native.index.registry.languages,...native.index.registry.frameworks].map(a=>[a.id,a.version.replace('/callable-facts-v1','')]).sort()));assert.notEqual(oldParser,native.index.registry.fingerprint());
  const oldExtractor=sha256(JSON.stringify([oldParser,'scoped-resolver-v4'])),snapshot=g.exportSnapshot()!.semantic;snapshot.extractorFingerprint=oldExtractor;
  const key=digest(snapshot.scope),id=digest(snapshot),db=native.store.db;db.prepare('INSERT OR IGNORE INTO evidence_v1_snapshots(scope,id,payload) VALUES(?,?,?)').run(key,id,canonical(snapshot));db.prepare('UPDATE evidence_v1_heads SET id=? WHERE scope=?').run(id,key);
  const stored=native.store.graph(),caller=native.store.chunks().find(c=>c.qualifiedName==='methods.Child.relay')!,edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS')!;
  const unresolved=sha256(JSON.stringify(['external','methods.ts','this.helper']));stored.nodes.push({id:unresolved,name:'this.helper',path:null,kind:'unresolved'});edge.target=unresolved;edge.metadata.resolution='unresolved';
  const options=native.index.options,git=await gitSnapshot(engine.workspace,engine.config.storage.stateDir),fp=sha256(JSON.stringify([oldExtractor,options.embedding?.id??null,options.embedding?.dimension??0,options.enableGraph,git.git.head,native.index.frameworks.map(f=>[f.id,f.version])]));
  native.store.transaction(()=>{for(const chunk of native.store.chunks()){delete chunk.callable;chunk.parserVersion=chunk.parserVersion.replace('/callable-facts-v1','');db.prepare('UPDATE native_chunks SET payload=? WHERE id=?').run(JSON.stringify(chunk),chunk.id);}native.store.replaceGraph(stored.nodes,stored.edges);native.store.setMeta('fingerprint',fp);});generation=native.store.generation();
 }finally{engine.close();}
 engine=await ContextEngine.open(root,{config});
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!,old=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});assert.ok(old.claims.length);assert.ok(old.claims.every(c=>c.freshness==='STALE'&&c.reasons.includes('EXTRACTOR_CHANGED_REVALIDATE')));
  assert.equal((await native.index.refresh()).invalidated,true);assert.notEqual(native.store.generation(),generation);
  const base=native.store.chunks().find(c=>c.qualifiedName==='methods.Base.helper')!;assert.equal(base.fileHash,sha256(modifiers));assert.equal(base.callable?.visibility,'PROTECTED');await g.rebuild();
  const current=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});assert.ok(current.claims.some(c=>c.subject.label.endsWith('Child.relay')&&c.object?.label.endsWith('Base.helper')&&c.freshness==='CURRENT'));assert.ok(current.claims.every(c=>c.verification==='UNVERIFIED'));
 }finally{engine.close();}
});
