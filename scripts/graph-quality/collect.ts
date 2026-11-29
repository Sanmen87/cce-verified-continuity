import assert from 'node:assert/strict';
import {EvidenceGraph,type ContextEngine} from '../../packages/core/src/index.ts';
import type {Observation,Project} from './model.ts';

/** Producer-only collector: takes a source manifest, never gold labels. One offline export, not a retrieval path. */
export async function collect(engine:ContextEngine,project:Pick<Project,'id'|'files'>):Promise<Observation>{
 const native=engine.native!;assert.ok(native,'Native backend required');const index=await native.index.refresh();
 const graph=EvidenceGraph.open(engine,{experimental:true})!;await graph.rebuild();const projection=graph.exportSnapshot()!;
 const sources:Observation['sources']={};for(const f of project.files){const s=await engine.workspace.read(f.path,engine.config.retrieval.maxFileBytes);assert.equal(s.sha256,f.sha256,'Source changed during audit');sources[f.path]=s;}
 const scope=projection.semantic.scope;assert.equal(scope.projectId,engine.workspace.projectId);assert.equal(scope.sessionId,engine.sessionId);
 const snapshot=native.store.graph();return{projectId:project.id,scope,sources,chunks:native.store.chunks(),nodes:snapshot.nodes,edges:snapshot.edges,projection,
  producer:{index,generation:native.store.generation(),parserFingerprint:native.index.registry.fingerprint(),sourceSnapshot:projection.semantic.sourceSnapshot,coverage:projection.semantic.coverage}};
}
