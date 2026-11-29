import {sha256,safeName} from '../workspace.ts';
import {containsSecret} from '../native/secrets.ts';
import {SEMANTIC_CONTRACT_VERSION,type AnalysisRequest,type SemanticCapabilities,type SemanticObservation,type SemanticProvider,type SemanticResult} from './contracts.ts';
const identifier=(s:unknown)=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(s);
const hash=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const text=(s:unknown)=>typeof s==='string'&&s.length>0&&s.length<=512&&!/[\0\r\n]/.test(s);
const keys=(o:object,k:string[])=>Object.keys(o).sort().join('|')===[...k].sort().join('|');
function frozen<T>(value:T):T{if(value&&typeof value==='object'){Object.values(value).forEach(frozen);Object.freeze(value);}return value;}
export function semanticSourceSnapshot(sources:AnalysisRequest['sources']):string{return sha256(JSON.stringify(sources.map(s=>[s.path,s.sha256]).sort()));}
function capabilities(c:SemanticCapabilities){
 return Array.isArray(c.languages)&&c.languages.length>0&&c.languages.length<=32&&c.languages.every(identifier)&&['definitions','references','callResolution','inheritance','bindings'].every(k=>typeof c[k as keyof SemanticCapabilities]==='boolean');
}
function validate(result:SemanticResult,request:AnalysisRequest,c:SemanticCapabilities){
 if(!result||!keys(result,['status','facts','diagnostics'])||!['COMPLETE','PARTIAL','UNAVAILABLE'].includes(result.status)||!Array.isArray(result.facts)||!Array.isArray(result.diagnostics)||result.diagnostics.length>100||result.facts.length>request.limits.maxFacts)throw Error('Invalid result');
 if(result.status==='UNAVAILABLE'&&result.facts.length)throw Error('Unavailable cannot supply facts');
 const sources=new Map(request.sources.map(s=>[s.path,{sha256:s.sha256,lines:s.text.split('\n').length}]));
 const span=(s:unknown)=>{if(!s||typeof s!=='object'||!keys(s,['path','sha256','startLine','endLine']))return false;const v=s as Record<string,unknown>,source=sources.get(String(v.path));return source&&source.sha256===v.sha256&&Number.isSafeInteger(v.startLine)&&Number.isSafeInteger(v.endLine)&&Number(v.startLine)>=1&&Number(v.endLine)>=Number(v.startLine)&&Number(v.endLine)<=source.lines;};
 let bytes=64;
 for(const d of result.diagnostics)if(!d||!keys(d,['code','severity'])||!/^[A-Z][A-Z0-9_]{0,79}$/.test(d.code)||!['info','warning','error'].includes(d.severity))throw Error('Invalid diagnostics');
 bytes+=Buffer.byteLength(JSON.stringify(result.diagnostics));if(bytes>request.limits.maxResultBytes)throw Error('Result byte limit');
 for(const f of result.facts){
  if(!f||!span(f.source))throw Error('Invalid source binding');
  if(f.kind==='DEFINITION'){
   if(!c.definitions||!keys(f,['kind','name','entityKind','source','role'])||!text(f.name)||!text(f.entityKind)||!['IMPLEMENTATION','DECLARATION_ONLY','UNKNOWN'].includes(f.role))throw Error('Invalid definition');
  }else if(f.kind==='REFERENCE'){
   if(!c.references||!keys(f,['kind','name','source','target','namespace'])||!text(f.name)||f.target!==null&&!span(f.target)||!['VALUE','TYPE','BOTH'].includes(f.namespace))throw Error('Invalid reference');
  }else if(f.kind==='BINDING'){
   if(!c.bindings||!keys(f,['kind','name','source','scopeId','bindingKind','namespace'])||!text(f.name)||!text(f.scopeId)||!['PARAMETER','LOCAL','LOOP','IMPORT'].includes(f.bindingKind)||!['VALUE','TYPE','BOTH'].includes(f.namespace))throw Error('Invalid binding');
  }else if(f.kind==='RELATION'){
   if(!keys(f,['kind','subject','expression','relation','source','target','resolution'])||!text(f.subject)||!text(f.expression)||!['CALLS','REFERENCES','INHERITS'].includes(f.relation)||!['STATIC_RESOLVED','STATIC_INFERRED','UNKNOWN'].includes(f.resolution)||f.target!==null&&!span(f.target)||(f.resolution==='UNKNOWN')!==(f.target===null)||f.relation==='CALLS'&&!c.callResolution||f.relation==='REFERENCES'&&!c.references||f.relation==='INHERITS'&&!c.inheritance)throw Error('Invalid relation');
  }else throw Error('Unsupported fact kind');
  const serialized=JSON.stringify(f);bytes+=Buffer.byteLength(serialized)+1;if(bytes>request.limits.maxResultBytes||containsSecret(serialized))throw Error('Result limit/redaction');
 }
}
/** Explicit trusted-code registration only: no module names, executable paths or shell from config. */
export class SemanticProviderRegistry {
 private providers=new Map<string,{provider:SemanticProvider;id:string;version:string;analysisFingerprint:string;capabilities:SemanticCapabilities}>();
 register(provider:SemanticProvider):void{
  if(!identifier(provider.id)||!text(provider.version)||!hash(provider.analysisFingerprint)||!capabilities(provider.capabilities)||typeof provider.analyze!=='function'||this.providers.has(provider.id))throw Error('Invalid/duplicate semantic provider');
  this.providers.set(provider.id,{provider,id:provider.id,version:provider.version,analysisFingerprint:provider.analysisFingerprint,capabilities:frozen(structuredClone(provider.capabilities))});
 }
 list(){return [...this.providers.values()].map(p=>({id:p.id,version:p.version,analysisFingerprint:p.analysisFingerprint,capabilities:structuredClone(p.capabilities)}));}
 async observe(id:string,request:AnalysisRequest,timeoutMs:number):Promise<SemanticObservation>{
  if(!identifier(id)||request.contractVersion!==SEMANTIC_CONTRACT_VERSION||!hash(request.projectId)||!hash(request.sourceSnapshot)||!hash(request.analysisConfigSha256)||semanticSourceSnapshot(request.sources)!==request.sourceSnapshot||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Invalid semantic request');
  if(!Number.isSafeInteger(request.limits.maxFacts)||request.limits.maxFacts<1||request.limits.maxFacts>100000||!Number.isSafeInteger(request.limits.maxResultBytes)||request.limits.maxResultBytes<1024||request.limits.maxResultBytes>16777216||request.sources.length>256||new Set(request.sources.map(s=>s.path)).size!==request.sources.length||request.sources.some(s=>!text(s.path)||/[:\\]/.test(s.path)||s.path.startsWith('/')||s.path.split('/').some(p=>!p||p==='.'||p==='..')||!safeName(s.path)||typeof s.text!=='string'||sha256(s.text)!==s.sha256)||request.sources.reduce((n,s)=>n+Buffer.byteLength(s.text),0)>16777216)throw Error('Invalid semantic sources/limits');
  const entry=this.providers.get(id),base:SemanticObservation={providerId:id,providerVersion:entry?.version??null,status:'UNAVAILABLE',identity:{contractVersion:request.contractVersion,projectId:request.projectId,sourceSnapshot:request.sourceSnapshot,analysisConfigSha256:request.analysisConfigSha256,analysisFingerprint:entry?.analysisFingerprint??null},facts:[],diagnostics:[],mode:'observe',observation:'INFERRED',verification:'UNVERIFIED',trusted:false};
  if(!entry)return{...base,diagnostics:[{code:'PROVIDER_NOT_REGISTERED',severity:'warning'}]};
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const timeout=new Promise<'TIMEOUT'>(resolve=>{timer=setTimeout(()=>{resolve('TIMEOUT');controller.abort();},timeoutMs);});
  try{
   // A timeout bounds cooperative asynchronous work, not CPU hangs or arbitrary trusted code.
   const result=await Promise.race([Promise.resolve().then(()=>entry.provider.analyze(frozen(structuredClone(request)),controller.signal)),timeout]);
   if(result==='TIMEOUT')return{...base,status:'TIMEOUT',diagnostics:[{code:'PROVIDER_TIMEOUT',severity:'error'}]};
   try{const copy=structuredClone(result);validate(copy,request,entry.capabilities);return{...base,...copy};}
   catch{return{...base,status:'INVALID',diagnostics:[{code:'INVALID_PROVIDER_RESULT',severity:'error'}]};}
  }catch{return{...base,status:'ERROR',diagnostics:[{code:'PROVIDER_EXCEPTION',severity:'error'}]};}
  finally{if(timer)clearTimeout(timer);}
 }
}
