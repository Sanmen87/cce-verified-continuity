import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {defaultAdapters} from '../packages/core/src/native/defaults.ts';
import {buildGraph} from '../packages/core/src/native/graph.ts';
import {ContextEngine,EvidenceGraph,sha256} from '../packages/core/src/index.ts';
import {canonical,digest,evidence} from '../packages/core/src/evidence/canonical.ts';
import {gitSnapshot} from '../packages/core/src/git.ts';
import {fixture} from './helpers.ts';

async function graph(sources:Record<string,string>){
 const registry=defaultAdapters(true),parsed=await Promise.all(Object.entries(sources).map(([p,s])=>registry.language(p).parse(p,s,sha256(s))));for(const p of parsed)assert.deepEqual(p.diagnostics,[]);
 const chunks=parsed.flatMap(p=>p.chunks),g=buildGraph(chunks,p=>registry.language(p),[],{resolution:'scoped'});
 const call=(name:string,expression:string)=>g.edges.filter(e=>e.relation==='CALLS'&&chunks.find(c=>c.id===e.source)?.qualifiedName===name&&(e.metadata.expression===expression||(e.metadata.expressions as string[]|undefined)?.includes(expression))).map(e=>({edge:e,target:g.nodes.find(n=>n.id===e.target)!}));
 return{...g,chunks,call};
}
const ts=`export class Base {
  execute() { return 1; }
  helper() { return 2; }
}
export class Child extends Base {
  execute() { return 3; }
  run() { return this.helper() + this.execute() + super.execute(); }
}
`;
test('Python single-base inherited method resolves while current override wins',async()=>{
 const g=await graph({'objects.py':`class Base:
    def helper(self):
        return 1
    def execute(self):
        return 2
class Middle(Base):
    pass
class Child(Middle):
    def execute(self):
        return 3
    def run(self):
        return self.helper() + self.execute()
`});assert.equal(g.call('objects.Child.run','self.helper')[0]?.target.name,'objects.Base.helper');assert.equal(g.call('objects.Child.run','self.execute')[0]?.target.name,'objects.Child.execute');
});
test('TypeScript inherited lookup and explicit super select different targets',async()=>{
 const g=await graph({'objects.ts':ts});for(const [expr,want]of [['this.helper','objects.Base.helper'],['this.execute','objects.Child.execute'],['super.execute','objects.Base.execute']]){const row=g.call('objects.Child.run',expr!)[0]!;assert.equal(row.target.name,want);assert.equal(row.edge.confidence,'inferred');}
});
test('base aliases and namespaces are resolved lexically across files',async()=>{
 const g=await graph({'base.py':'class Root:\n    def helper(self):\n        return 1\n','app.py':'from base import Root as Parent\nclass Child(Parent):\n    def run(self):\n        return self.helper()\n','base.ts':'export class Root { helper() { return 1; } }\n','app.ts':"import * as ns from './base.js';\nexport class Child extends ns.Root { run() { return this.helper(); } }\n"});assert.equal(g.call('app.Child.run','self.helper')[0]?.target.name,'base.Root.helper');assert.equal(g.call('app.Child.run','this.helper')[0]?.target.name,'base.Root.helper');
});
test('missing method, unknown base and dynamic base remain unresolved',async()=>{
 const g=await graph({'unknown.py':'class Root:\n    pass\nclass Missing(Root):\n    def run(self):\n        return self.helper()\nclass Unknown(NoSuchBase):\n    def run(self):\n        return self.helper()\nclass Dynamic(factory()):\n    def run(self):\n        return self.helper()\n'});for(const c of ['Missing','Unknown','Dynamic'])assert.equal(g.call('unknown.'+c+'.run','self.helper')[0]?.target.kind,'unresolved');
});
test('Python multiple inheritance and any cycle in the required base chain abstain',async()=>{
 const g=await graph({'cycles.py':'class A(B):\n    def helper(self):\n        return 1\nclass B(A):\n    pass\nclass Cycle(A):\n    def run(self):\n        return self.helper()\nclass Left:\n    def helper(self):\n        return 2\nclass Right:\n    pass\nclass Multiple(Left, Right):\n    def run(self):\n        return self.helper()\n'});for(const c of ['Cycle','Multiple'])assert.equal(g.call('cycles.'+c+'.run','self.helper')[0]?.target.kind,'unresolved');
});
test('TypeScript cycle is rejected even when the first base declares the desired method',async()=>{
 const g=await graph({'cycles.ts':'class A extends B { helper(){ return 1; } }\nclass B extends A {}\nclass Child extends A { run(){ return this.helper() + super.helper(); } }\n'});for(const expr of ['this.helper','super.helper'])assert.equal(g.call('cycles.Child.run',expr)[0]?.target.kind,'unresolved');
});
test('eight base edges resolve; longer chains return UNKNOWN',async()=>{
 const source='class B0 { helper(){ return 1; } }\n'+Array.from({length:9},(_,i)=>`class B${i+1} extends B${i} { run(){ return this.helper(); } }`).join('\n');const g=await graph({'depth.ts':source});assert.equal(g.call('depth.B8.run','this.helper')[0]?.target.name,'depth.B0.helper');assert.equal(g.call('depth.B9.run','this.helper')[0]?.target.kind,'unresolved');
});
test('own property blocks base method; abstract/interface declarations do not supply inherited implementations',async()=>{
 const g=await graph({'shape.ts':'class Base { helper(){ return 1; } }\nclass Property extends Base { helper: any; run(){ return this.helper(); } }\ninterface Shape { helper(): number; }\nclass FromInterface extends Shape { run(){ return this.helper(); } }\nabstract class Abstract { abstract helper(): number; }\nclass FromAbstract extends Abstract { run(){ return this.helper(); } }\n'});for(const c of ['Property','FromInterface','FromAbstract'])assert.equal(g.call('shape.'+c+'.run','this.helper')[0]?.target.kind,'unresolved');
});
test('shadowed bases, unknown receivers and reassigned self cannot borrow a base method',async()=>{
 const g=await graph({'scope.py':'class Base:\n    def helper(self):\n        return 1\ndef factory(Base):\n    class Child(Base):\n        def run(self):\n            return self.helper()\n    return Child\nclass Child(Base):\n    def run(self, callback):\n        self = callback\n        return self.helper()\ndef dynamic(receiver):\n    return receiver.helper()\n'});for(const [source,expr]of [['scope.factory.Child.run','self.helper'],['scope.Child.run','self.helper'],['scope.dynamic','receiver.helper']])assert.equal(g.call(source!,expr!)[0]?.target.kind,'unresolved');
});
test('static receivers and a JS self name cannot borrow instance methods',async()=>{
 const py=await graph({'static.py':'class Base:\n    def helper(self):\n        return 1\nclass Child(Base):\n    @staticmethod\n    def run(self):\n        return self.helper()\n'});assert.equal(py.call('static.Child.run','self.helper')[0]?.target.kind,'unresolved');
 const ts=await graph({'static.ts':'class Base { helper(){ return 1; } }\nclass Child extends Base { static run(){ return this.helper() + super.helper(); } normal(){ return self.helper(); } }\n'});for(const expr of ['this.helper','super.helper'])assert.equal(ts.call('static.Child.run',expr)[0]?.target.kind,'unresolved');assert.equal(ts.call('static.Child.normal','self.helper')[0]?.target.kind,'unresolved');
});
test('decorated classes and custom metaclass chains are outside the first slice',async()=>{
 const g=await graph({'custom.py':'@replace\nclass Decorated:\n    def helper(self):\n        return 1\nclass FromDecorator(Decorated):\n    def run(self):\n        return self.helper()\nclass Custom(metaclass=Meta):\n    def helper(self):\n        return 2\nclass FromMeta(Custom):\n    def run(self):\n        return self.helper()\n'});for(const c of ['FromDecorator','FromMeta'])assert.equal(g.call('custom.'+c+'.run','self.helper')[0]?.target.kind,'unresolved');
});
test('base binding is evaluated outside the class body, consistent with INHERITS',async()=>{
 const g=await graph({'scope.py':'class Base:\n    def helper(self):\n        return 1\nclass Child(Base):\n    class Base:\n        def helper(self):\n            return 99\n    def run(self):\n        return self.helper()\n'});assert.equal(g.call('scope.Child.run','self.helper')[0]?.target.name,'scope.Base.helper');const child=g.chunks.find(c=>c.qualifiedName==='scope.Child')!,edge=g.edges.find(e=>e.source===child.id&&e.relation==='INHERITS')!;assert.equal(g.nodes.find(n=>n.id===edge.target)?.name,'scope.Base');
});
test('v2 cached UNKNOWN is recomputed after upgrade; old Evidence is STALE without source changes',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'objects.ts'),ts);const config={retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false}};let engine=await ContextEngine.open(root,{config}),generation='';
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();const stored=native.store.graph(),caller=native.store.chunks().find(c=>c.qualifiedName==='objects.Child.run')!,edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS'&&(e.metadata.expression==='this.helper'||(e.metadata.expressions as string[]|undefined)?.includes('this.helper')))!;
  const oldTarget=edge.target,id=sha256(JSON.stringify(['external',caller.path,'this.helper']));if(!stored.nodes.some(n=>n.id===id))stored.nodes.push({id,name:'this.helper',path:null,kind:'unresolved'});edge.target=id;edge.metadata.resolution='unresolved';
  const snapshot=g.exportSnapshot()!.semantic,original=snapshot.claims.find(c=>c.subject.nativeId===caller.id&&c.literal?.startsWith('CALLS:')&&c.evidenceIds.some(eid=>{const e=snapshot.evidence.find(e=>e.id===eid);return e?.type==='STATIC_RELATION'&&e.source===caller.id&&e.target===oldTarget;}));
  assert.ok(original);const oldRef=snapshot.evidence.find(e=>e.type==='STATIC_RELATION'&&original.evidenceIds.includes(e.id))!;assert.ok(oldRef.type==='STATIC_RELATION');const {id:_old,...body}=oldRef,replacement=evidence({...body,target:id});snapshot.evidence.push(replacement);original.evidenceIds=original.evidenceIds.map(e=>e===oldRef.id?replacement.id:e).sort();original.object=null;original.literal='CALLS:'+id;original.logicalId=digest([snapshot.scope,original.subject.id,original.predicate,original.literal]);const {id:_claim,...rest}=original;original.id=digest(rest);
  const v2=sha256(JSON.stringify([native.index.registry.fingerprint(),'scoped-resolver-v2']));snapshot.extractorFingerprint=v2;const key=digest(snapshot.scope),sid=digest(snapshot),db=native.store.db;db.prepare('INSERT OR IGNORE INTO evidence_v1_snapshots(scope,id,payload) VALUES(?,?,?)').run(key,sid,canonical(snapshot));db.prepare('UPDATE evidence_v1_heads SET id=? WHERE scope=?').run(sid,key);
  const options=native.index.options,git=await gitSnapshot(engine.workspace,engine.config.storage.stateDir),fp=sha256(JSON.stringify([v2,options.embedding?.id??null,options.embedding?.dimension??0,options.enableGraph,git.git.head,native.index.frameworks.map(f=>[f.id,f.version])]));native.store.transaction(()=>{native.store.replaceGraph(stored.nodes,stored.edges);native.store.setMeta('fingerprint',fp);});generation=native.store.generation();
 }finally{engine.close();}
 engine=await ContextEngine.open(root,{config});try{const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!,old=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});assert.ok(old.claims.some(c=>c.subject.label.endsWith('.Child.run')&&c.object===null));assert.ok(old.claims.every(c=>c.freshness==='STALE'&&c.reasons.includes('EXTRACTOR_CHANGED_REVALIDATE')));assert.equal((await native.reindex()).invalidated,true);assert.notEqual(native.store.generation(),generation);await g.rebuild();const current=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});assert.ok(current.claims.some(c=>c.subject.label.endsWith('.Child.run')&&c.object?.label.endsWith('.Base.helper')&&c.freshness==='CURRENT'));assert.ok(current.claims.every(c=>c.verification==='UNVERIFIED'));}finally{engine.close();}
});
