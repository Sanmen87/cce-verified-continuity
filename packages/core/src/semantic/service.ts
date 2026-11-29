import type {ContextEngine} from '../index.ts';
import {Retrieval} from '../retrieval.ts';
import {sha256} from '../workspace.ts';
import {containsSecret} from '../native/secrets.ts';
import {SEMANTIC_CONTRACT_VERSION,type AnalysisRequest,type SemanticObservationReport,type SemanticProvider} from './contracts.ts';
import {NativeSemanticProvider} from './native.ts';
import {SemanticProviderRegistry,semanticSourceSnapshot} from './registry.ts';
export interface SemanticObserveOptions {files?:string[];analysisConfig?:unknown}
/** Manually invoked observe-only service; has no graph/ledger/recovery writer. */
export class SemanticObservationService {
 readonly registry=new SemanticProviderRegistry();private engine:ContextEngine;
 constructor(engine:ContextEngine,providers:readonly SemanticProvider[]=[]){
  this.engine=engine;this.registry.register(new NativeSemanticProvider(engine));for(const p of providers)this.registry.register(p);
 }
 async observe(options:SemanticObserveOptions={}):Promise<SemanticObservationReport>{
  const engine=this.engine,config=engine.config.semantic;
  const inventory=new Retrieval(engine.workspace,engine.config),allowed=new Set(await inventory.files(true));
  const paths=[...new Set((options.files??[...allowed]).map(p=>engine.workspace.normalize(p)))].sort();
  if(paths.length>config.maxFiles||paths.some(p=>!allowed.has(p)))throw Error('Semantic source outside allowed inventory or file limit');
  const sources:AnalysisRequest['sources'][number][]=[];let bytes=0,omitted=0;
  for(const p of paths){
   let source:{text:string;sha256:string};
   try{source=await engine.workspace.read(p,engine.config.retrieval.maxFileBytes);if(containsSecret(source.text))throw Error('Redacted');}
   catch{if(options.files)throw Error('Requested semantic source unavailable or redacted');omitted++;continue;}
   bytes+=Buffer.byteLength(source.text);
   if(bytes>config.maxSourceBytes)throw Error('Semantic source byte limit');
   sources.push({path:p,...source});
  }
  const configText=JSON.stringify(options.analysisConfig??{});if(configText===undefined||Buffer.byteLength(configText)>65536||containsSecret(configText))throw Error('Invalid semantic analysis config');
  const request:AnalysisRequest={contractVersion:SEMANTIC_CONTRACT_VERSION,projectId:engine.workspace.projectId,sources,sourceSnapshot:semanticSourceSnapshot(sources),analysisConfigSha256:sha256(configText),limits:{maxFacts:config.maxFacts,maxResultBytes:config.maxResultBytes}};
  const providers=[];
  for(const id of config.providers)providers.push(await this.registry.observe(id,request,config.timeoutMs));
  if(omitted)for(const p of providers)if(['COMPLETE','PARTIAL'].includes(p.status)){p.status='PARTIAL';p.diagnostics.push({code:'SOURCE_INPUT_OMITTED',severity:'warning'});}
  // Detect edits/deletion/ignore changes while an asynchronous provider was working. No partial CURRENT claim.
  let changed=false;
  try{
   const after=new Set(await inventory.files(true));if(paths.some(p=>!after.has(p)))changed=true;
   if(!options.files&&(after.size!==allowed.size||[...after].some(p=>!allowed.has(p))))changed=true;
   for(const s of sources)if((await engine.workspace.read(s.path,engine.config.retrieval.maxFileBytes)).sha256!==s.sha256)changed=true;
  }catch{changed=true;}
  if(changed)for(const p of providers)if(['COMPLETE','PARTIAL'].includes(p.status)){p.status='STALE';p.facts=[];p.diagnostics=[{code:'SOURCES_CHANGED_DURING_ANALYSIS',severity:'warning'}];}
  return{status:'OBSERVED',mode:'observe',providers};
 }
}
