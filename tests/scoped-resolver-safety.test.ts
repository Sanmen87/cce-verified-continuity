import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {defaultAdapters} from '../packages/core/src/native/defaults.ts';
import {buildGraph} from '../packages/core/src/native/graph.ts';
import {ContextEngine,EvidenceGraph,sha256} from '../packages/core/src/index.ts';
import {canonical,digest} from '../packages/core/src/evidence/canonical.ts';
import {gitSnapshot} from '../packages/core/src/git.ts';
import {fixture} from './helpers.ts';

async function graph(file:string,text:string){
 const registry=defaultAdapters(true),parsed=await registry.language(file).parse(file,text,sha256(text));assert.deepEqual(parsed.diagnostics,[]);
 const g=buildGraph(parsed.chunks,p=>registry.language(p),[],{resolution:'scoped'});
 const call=(name:string,expression:string)=>g.edges.filter(e=>e.relation==='CALLS'&&parsed.chunks.find(c=>c.id===e.source)?.qualifiedName===name&&(e.metadata.expression===expression||(e.metadata.expressions as string[]|undefined)?.includes(expression))).map(e=>g.nodes.find(n=>n.id===e.target)!);
 return{...g,chunks:parsed.chunks,call};
}
const python=`def recurse(recurse):
    return recurse()
def assigned(callback):
    assigned = callback
    return assigned()
def nested():
    def nested():
        return 1
    return nested()
def real(n):
    return 1 if n == 0 else real(n - 1)
`;
const typescript=`export function recurse(recurse: () => number) { return recurse(); }
export function assigned(callback: () => number) { const assigned = callback; return assigned(); }
export function nested() { function nested() { return 1; } return nested(); }
export function real(n: number): number { return n === 0 ? 1 : real(n - 1); }
`;
for(const [file,text] of [['safety.py',python],['safety.ts',typescript]] as const)test('scoped recursion respects parameter/local/nested shadows: '+file,async()=>{
 const g=await graph(file,text);for(const name of ['recurse','assigned'])assert.equal(g.call('safety.'+name,name)[0]?.kind,'unresolved',name);
 assert.equal(g.call('safety.nested','nested')[0]?.name,'safety.nested.nested');assert.equal(g.call('safety.real','real')[0]?.name,'safety.real');
});
test('receiver reassignment and nested shadow abstain; unchanged self and captured self still resolve',async()=>{
 const g=await graph('receiver.py',`class Owner:
    def execute(self):
        return 1
    def normal(self):
        return self.execute()
    def rebound(self, callback):
        self = callback
        return self.execute()
    def shadowed(self):
        def inner(self):
            return self.execute()
        return inner
    def captured(self):
        def inner():
            return self.execute()
        return inner
`);
 for(const name of ['rebound','shadowed.inner'])assert.equal(g.call('receiver.Owner.'+name,'self.execute')[0]?.kind,'unresolved',name);
 for(const name of ['normal','captured.inner'])assert.equal(g.call('receiver.Owner.'+name,'self.execute')[0]?.name,'receiver.Owner.execute',name);
});
test('fresh Evidence projection preserves UNKNOWN for shadowed callable and remains inferred/unverified',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'safety.py'),python);await writeFile(path.join(root,'safety.ts'),typescript);
 const engine=await ContextEngine.open(root,{config:{retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false}}});
 try{const g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();const rows=(await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536})).claims.filter(c=>c.literal?.startsWith('CALLS:')&&/safety\.(?:py|ts)::safety\.(?:recurse|assigned)$/.test(c.subject.label));assert.equal(rows.length,4);for(const row of rows){assert.equal(row.object,null);assert.equal(row.freshness,'CURRENT');assert.equal(row.extraction,'STATIC_INFERENCE');assert.equal(row.observation,'INFERRED');assert.equal(row.verification,'UNVERIFIED');}}
 finally{engine.close();}
});
test('resolver upgrade invalidates a persisted v1 index and marks parser-only Evidence fingerprint STALE',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'safety.py'),python);
 const config={retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'scoped',enableVector:false}};
 let engine=await ContextEngine.open(root,{config});let oldGeneration:string;
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();
  const snapshot=g.exportSnapshot()!.semantic;snapshot.extractorFingerprint=native.index.registry.fingerprint();const key=digest(snapshot.scope),id=digest(snapshot),db=native.store.db;
  db.prepare('INSERT OR IGNORE INTO evidence_v1_snapshots(scope,id,payload) VALUES(?,?,?)').run(key,id,canonical(snapshot));db.prepare('UPDATE evidence_v1_heads SET id=? WHERE scope=?').run(id,key);
  const stored=native.store.graph(),caller=native.store.chunks().find(c=>c.name==='recurse')!,edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS')!;edge.target=caller.id;edge.metadata.resolution='recursive-function';
  const git=await gitSnapshot(engine.workspace,engine.config.storage.stateDir),options=native.index.options;
  const oldFingerprint=sha256(JSON.stringify([native.index.registry.fingerprint(),options.embedding?.id??null,options.embedding?.dimension??0,options.enableGraph,git.git.head,native.index.frameworks.map(f=>[f.id,f.version]),'scoped-resolver-v1']));
  native.store.transaction(()=>{native.store.replaceGraph(stored.nodes,stored.edges);native.store.setMeta('fingerprint',oldFingerprint);});oldGeneration=native.store.generation();
 }finally{engine.close();}
 engine=await ContextEngine.open(root,{config});
 try{
  const native=engine.native!,g=EvidenceGraph.open(engine,{experimental:true})!;const before=await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536});assert.ok(before.claims.length);assert.ok(before.claims.every(c=>c.freshness==='STALE'&&c.reasons.includes('EXTRACTOR_CHANGED_REVALIDATE')));
  const reindexed=await native.reindex();assert.equal(reindexed.invalidated,true);assert.notEqual(native.store.generation(),oldGeneration!);const caller=native.store.chunks().find(c=>c.name==='recurse')!,stored=native.store.graph(),edge=stored.edges.find(e=>e.source===caller.id&&e.relation==='CALLS')!;assert.equal(stored.nodes.find(n=>n.id===edge.target)?.kind,'unresolved');await g.rebuild();assert.ok((await g.search({predicate:'STATICALLY_REFERENCES',limit:50,maxBytes:65536})).claims.every(c=>c.freshness==='CURRENT'));
 }finally{engine.close();}
});
test('legacy Evidence extractor identity remains parser-only',async t=>{const root=await fixture(t),engine=await ContextEngine.open(root,{config:{retrieval:{backend:'hybrid-native'},hybrid:{symbolResolution:'legacy',enableVector:false}}});try{const g=EvidenceGraph.open(engine,{experimental:true})!;await g.rebuild();assert.equal(g.exportSnapshot()!.semantic.extractorFingerprint,engine.native!.index.registry.fingerprint());}finally{engine.close();}});
