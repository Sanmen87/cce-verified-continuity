import type {ContextEngine} from '../index.ts';
import {sha256} from '../workspace.ts';
import {gitSnapshot} from '../git.ts';
import type {CodeChunk} from '../native/contracts.ts';
import type {AnalysisRequest,SemanticCapabilities,SemanticFact,SemanticProvider,SemanticResult,SemanticSpan} from './contracts.ts';
/** Reads existing scoped Native facts and Git identity; no refresh, writes or project command execution. */
export class NativeSemanticProvider implements SemanticProvider {
 readonly id='native';readonly version='native-observer-v0';
 readonly capabilities:SemanticCapabilities={languages:['python','javascript','typescript','tsx'],definitions:true,references:true,callResolution:true,inheritance:true,bindings:false};
 private engine:ContextEngine;
 constructor(engine:ContextEngine){this.engine=engine;}
 get analysisFingerprint(){return this.engine.native?.index.extractorFingerprint()??'0'.repeat(64);}
 async analyze(request:Readonly<AnalysisRequest>,signal:AbortSignal):Promise<SemanticResult>{
  const native=this.engine.native,unavailable=(code:string):SemanticResult=>({status:'UNAVAILABLE',facts:[],diagnostics:[{code,severity:'warning'}]});
  if(!native)return unavailable('NATIVE_BACKEND_REQUIRED');
  if(this.engine.config.hybrid.symbolResolution!=='scoped')return unavailable('NATIVE_SCOPED_REQUIRED');
  if(!native.index.lastResult||!native.store.meta('fingerprint')||native.store.meta('graphSnapshot')==='disabled')return unavailable('NATIVE_INDEX_NOT_READY');
  if(request.projectId!==this.engine.workspace.projectId)return unavailable('WORKSPACE_MISMATCH');
  const generation=native.store.generation(),sources=new Map(request.sources.map(s=>[s.path,s.sha256])),manifest=native.store.files();
  // No cached relationship is treated as current without validating its complete indexed source closure.
  if(sources.size!==manifest.size||[...manifest].some(([p,h])=>sources.get(p)!==h))return unavailable('NATIVE_SOURCE_CLOSURE_NOT_CURRENT');
  const options=native.index.options,git=await gitSnapshot(this.engine.workspace,this.engine.config.storage.stateDir);
  const expected=sha256(JSON.stringify([native.index.extractorFingerprint(),options.embedding?.id??null,options.embedding?.dimension??0,options.enableGraph,git.git.head,native.index.frameworks.map(f=>[f.id,f.version])]));
  if(native.store.meta('fingerprint')!==expected)return unavailable('NATIVE_INDEX_IDENTITY_MISMATCH');
  const all=native.store.chunks(),byId=new Map(all.map(c=>[c.id,c])),facts:SemanticFact[]=[];
  const span=(c:CodeChunk):SemanticSpan=>({path:c.path,sha256:c.fileHash,startLine:c.startLine,endLine:c.endLine});
  const add=(fact:SemanticFact)=>{if(facts.length>=request.limits.maxFacts)return false;facts.push(fact);return true;};
  let partial=false;
  for(const c of all){
   if(signal.aborted)throw Error('Aborted');
   if(['module','import'].includes(c.kind))continue;
   if(!add({kind:'DEFINITION',name:c.qualifiedName,entityKind:c.kind,source:span(c),role:c.callable?.role??'UNKNOWN'})){partial=true;break;}
  }
  const graph=native.store.graph();
  if(!partial)for(const edge of graph.edges){
   if(signal.aborted)throw Error('Aborted');
   if(!['CALLS','REFERENCES','INHERITS'].includes(edge.relation))continue;
   const source=byId.get(edge.source),target=byId.get(edge.target);if(!source||source.fileHash!==edge.fileHash){partial=true;continue;}
   const expressions=(edge.metadata.expressions??[edge.metadata.expression]) as unknown[];
   for(const expression of expressions){
    if(typeof expression!=='string'||!expression){partial=true;continue;}
    if(!add({kind:'RELATION',subject:source.qualifiedName,expression,relation:edge.relation as 'CALLS'|'REFERENCES'|'INHERITS',source:span(source),target:target?span(target):null,resolution:target?'STATIC_INFERRED':'UNKNOWN'})){partial=true;break;}
   }
   if(facts.length>=request.limits.maxFacts){partial=true;break;}
  }
  if(native.store.generation()!==generation)return unavailable('NATIVE_SNAPSHOT_CHANGED');
  return{status:partial?'PARTIAL':'COMPLETE',facts,diagnostics:partial?[{code:'NATIVE_FACTS_PARTIAL',severity:'warning'}]:[]};
 }
}
