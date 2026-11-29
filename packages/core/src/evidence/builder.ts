import type {ContextEngine} from '../index.ts';
import type {CodeChunk,GraphEdge} from '../native/contracts.ts';
import type {ContextEvent} from '../lifecycle/contracts.ts';
import {containsSecret} from '../native/secrets.ts';
import {gitSnapshot} from '../git.ts';
import {contractRevisions} from '../lifecycle/task-contract.ts';
import {Retrieval} from '../retrieval.ts';
import {canonical,compare,digest,evidence} from './canonical.ts';
import {EVIDENCE_RULES_VERSION,type Claim,type EntityRef,type Evidence,type EvidenceLimits,type EvidenceScope,type Predicate,type Snapshot} from './contracts.ts';

export function scopeOf(engine:ContextEngine):EvidenceScope {return{projectId:engine.workspace.projectId,sessionId:engine.sessionId,branchId:engine.lifecycle?.branchId??'main'};}
export async function capture(engine:ContextEngine,check:()=>void=()=>{},retainSources=false){
  const scope=scopeOf(engine),files:Record<string,string|null>={};
  // A capture inventories allowed disk inputs; it must not recursively refresh Native.
  // The second capture is a final race guard, not a reusable cross-request cache.
  const sources=new Map<string,{text:string;sha256:string}>();let bytes=0;
  check();const paths=(await new Retrieval(engine.workspace,engine.config).files(true)).sort(compare);check();if(paths.length>20000)throw Error('Evidence file input limit');
  for(const file of paths){check();try{const source=await engine.workspace.read(file,engine.config.retrieval.maxFileBytes);if(containsSecret(source.text))continue;files[file]=source.sha256;if(retainSources){bytes+=Buffer.byteLength(source.text);if(bytes>128*1024*1024)throw Error('Evidence capture byte limit');sources.set(file,source);}}catch(error){if((error as Error).message==='Evidence capture byte limit')throw error;/* Native inventory also excludes unreadable, binary, secret and over-limit files. */}}
  const binding={projectId:scope.projectId,files,git:(await gitSnapshot(engine.workspace,engine.config.storage.stateDir)).git};
  const ledger=engine.lifecycle?.ledger,ledgerCutoff=ledger?.latestSequence(scope.sessionId,scope.branchId)??0,events:ContextEvent[]=[];
  if(ledger)for(let after=0;after<ledgerCutoff;){check();const page=ledger.list(scope.sessionId,scope.branchId,{after,before:ledgerCutoff,limit:1024});if(!page.length)break;events.push(...page);after=page.at(-1)!.sequence;if(events.length>10000)throw Error('Evidence ledger input limit');}
  const tracker=engine.quality?.tracker,contractSha256=tracker?.contractSha256??null;
  if(ledger&&tracker){const active=(await contractRevisions(ledger,scope.sessionId,scope.branchId)).at(-1);if(active&&JSON.stringify(active.revision.contract)!==JSON.stringify(tracker.contract))throw Error('Evidence contract revision mismatch');}
  const sourceSnapshot=digest(files),ledgerPrefixDigest=digest(events.map(e=>[e.id,e.sequence,e.recordHash]));
  const watermark=digest([scope,sourceSnapshot,binding.git,ledgerPrefixDigest,contractSha256,engine.native?.store.generation(),engine.native?.index.extractorFingerprint()]);
  return{scope,binding,sourceSnapshot,contractSha256,ledgerCutoff,ledgerPrefixDigest,events,watermark,sources};
}
export async function buildProjection(engine:ContextEngine,limits:EvidenceLimits,signal?:AbortSignal){
  const started=performance.now(),check=()=>{if(signal?.aborted)throw Error('Evidence build aborted');if(performance.now()-started>limits.maxWorkMs)throw Error('Evidence build work budget');};
  if(!engine.native)throw Error('Evidence projection requires hybrid-native');
  check();const beforeRefresh=await capture(engine,check),refreshed=await engine.native.index.refresh();check();
  const native=engine.native,store=native.store,input=await capture(engine,check),issues:string[]=[],evidenceMap=new Map<string,Evidence>(),claims=new Map<string,Claim>();
  if(beforeRefresh.sourceSnapshot!==input.sourceSnapshot||beforeRefresh.ledgerPrefixDigest!==input.ledgerPrefixDigest||beforeRefresh.contractSha256!==input.contractSha256||canonical(beforeRefresh.scope)!==canonical(input.scope))throw Error('Evidence input changed during refresh');
  if(refreshed.skippedFiles)issues.push('native-index-skipped-files');
  if(store.db.prepare("SELECT 1 FROM native_files WHERE diagnostics<>'[]' LIMIT 1").get())issues.push('native-parser-diagnostics');
  const addEvidence=(item:Evidence)=>{evidenceMap.set(item.id,item);return item.id;};
  const entity=(kind:EntityRef['kind'],key:string,label:string,version:unknown,nativeId:string|null=null):EntityRef=>({id:digest([kind==='CODE'?{projectId:input.scope.projectId}:input.scope,kind,key]),versionId:digest(version),kind,key,label,nativeId});
  const code=(chunk:CodeChunk)=>entity('CODE',chunk.id,chunk.path+'::'+chunk.qualifiedName,[chunk.fileHash,chunk.chunkHash,chunk.parserVersion,chunk.algorithmVersion],chunk.id);
  const span=(c:CodeChunk)=>evidence({type:'SOURCE_SPAN',path:c.path,sha256:c.fileHash,chunkId:c.id,chunkHash:c.chunkHash,startLine:c.startLine,endLine:c.endLine,parserVersion:c.parserVersion,algorithmVersion:c.algorithmVersion});
  const add=(subject:EntityRef,predicate:Predicate,object:EntityRef|null,literal:string|null,refs:Evidence[],inferred=false)=>{
    if(claims.size>=limits.maxClaims){issues.push('claim-limit');return;}
    const evidenceIds=[...new Set(refs.map(addEvidence))].sort(compare),body:Omit<Claim,'id'>={logicalId:digest([input.scope,subject.id,predicate,object?.id??literal]),subject,predicate,object,literal,extraction:inferred?'STATIC_INFERENCE':'DETERMINISTIC',observation:inferred?'INFERRED':'OBSERVED',verification:'UNVERIFIED',evidenceIds,ruleVersion:EVIDENCE_RULES_VERSION};
    claims.set(digest(body),{id:digest(body),...body});
  };
  if(store.chunkCount()>limits.maxChunks)issues.push('chunk-limit');
  const raw=store.db.prepare('SELECT payload FROM native_chunks ORDER BY path,id LIMIT ?').all(limits.maxChunks);
  const chunks:CodeChunk[]=[],byId=new Map<string,CodeChunk>();
  for(const row of raw){check();const candidate=JSON.parse(String(row.payload)) as CodeChunk;
    if(!['python','typescript','javascript','tsx'].includes(candidate.language))continue;
    try{const c=await native.index.fresh(candidate);if(containsSecret(c.text)){issues.push('redacted-source');continue;}chunks.push(c);byId.set(c.id,c);}catch{issues.push('stale-or-rejected-source');}
  }
  for(const c of chunks){check();const subject=code(c),source=span(c);
    if(/function|method|constructor/.test(c.kind))add(subject,'DECLARES_FUNCTION',null,c.qualifiedName,[source]);
    if(/class|interface|type/.test(c.kind))add(subject,'DECLARES_TYPE',null,c.qualifiedName,[source]);
    for(const callee of [...new Set(c.syntax.calls.map(call=>call.callee))].sort(compare))add(subject,'CONTAINS_CALL',null,callee,[source]);
  }
  const edgeCount=Number(store.db.prepare('SELECT count(*) n FROM native_edges').get()?.n??0);if(edgeCount>limits.maxEdges)issues.push('edge-limit');
  for(const row of store.db.prepare('SELECT payload FROM native_edges ORDER BY source,target,relation LIMIT ?').all(limits.maxEdges)){
    check();const edge=JSON.parse(String(row.payload)) as GraphEdge,c=byId.get(edge.source),target=byId.get(edge.target);if(!c)continue;
    if(edge.fileHash!==c.fileHash){issues.push('stale-edge');continue;}
    const ref=evidence({type:'STATIC_RELATION',source:edge.source,target:edge.target,relation:edge.relation,path:edge.path,sha256:edge.fileHash,resolution:edge.confidence,sourceSnapshot:input.sourceSnapshot});
    add(code(c),'STATICALLY_REFERENCES',target?code(target):null,edge.relation+':'+edge.target,[span(c),ref],true);
  }
  const tracker=engine.quality?.tracker;
  if(tracker){const contract=tracker.contract;
    for(const requirement of contract.requirements){check();if(containsSecret(requirement.clause)){issues.push('redacted-contract');continue;}
      const ref=evidence({type:'TASK_CONTRACT_REF',contractId:contract.id,contractSha256:tracker.contractSha256,requirementId:requirement.id,clause:requirement.clause}),subject=entity('REQUIREMENT',requirement.id,requirement.clause,[tracker.contractSha256,requirement.id]);
      for(const c of chunks)if(requirement.needs.some(n=>(!n.path||n.path===c.path)&&(!n.symbol||n.symbol===c.name||n.symbol===c.qualifiedName)))add(subject,'REQUIREMENT_TARGETS',code(c),null,[ref,span(c)]);
    }
  }
  for(const event of input.events){check();if(event.kind!=='TEST_EXECUTED'||event.origin!=='host')continue;
    try{const original=await engine.lifecycle!.ledger.original(input.scope.sessionId,input.scope.branchId,event.id);
      if(containsSecret(original.text)){issues.push('redacted-ledger-original');continue;}const value=JSON.parse(original.text) as Record<string,unknown>;
      if(value.type!=='CCE_APPROVED_CHECK'||value.contractSha256!==input.contractSha256||typeof value.receiptId!=='string'||typeof value.checkId!=='string'||!['PASS','FAIL','UNKNOWN'].includes(String(value.status))||!Array.isArray(value.requirementIds)||!value.requirementIds.every(id=>typeof id==='string'&&tracker?.contract.requirements.some(r=>r.id===id&&r.checks.includes(String(value.checkId)))))continue;
      const ledgerRef=evidence({type:'LEDGER_EVENT_REF',eventId:event.id,recordHash:event.recordHash,blobSha256:event.blobSha256,sequence:event.sequence});
      const receiptRef=evidence({type:'CHECK_RECEIPT_REF',receiptId:value.receiptId,checkId:value.checkId,contractSha256:input.contractSha256!,sessionId:event.sessionId,branchId:event.branchId,requirementIds:value.requirementIds as string[],recordedOutcome:value.status as 'PASS'|'FAIL'|'UNKNOWN'});
      add(entity('CHECK',value.receiptId,value.checkId,[event.id,event.recordHash]),'CHECK_EXECUTION_RECORDED',null,String(value.status),[ledgerRef,receiptRef]);
    }catch{issues.push('missing-or-invalid-ledger-original');}
  }
  check();if((await capture(engine,check)).watermark!==input.watermark)throw Error('Evidence input changed during rebuild');
  const snapshot:Snapshot={schemaVersion:1,scope:input.scope,sourceSnapshot:input.sourceSnapshot,contractSha256:input.contractSha256,ledgerCutoff:input.ledgerCutoff,ledgerPrefixDigest:input.ledgerPrefixDigest,extractorFingerprint:native.index.extractorFingerprint(),claims:[...claims.values()].sort((a,b)=>compare(a.id,b.id)),evidence:[...evidenceMap.values()].sort((a,b)=>compare(a.id,b.id)),coverage:{completeness:'UNVERIFIED',incomplete:issues.length>0,issues:[...new Set(issues)].sort(compare),files:store.files().size,claims:claims.size}};
  if(Buffer.byteLength(canonical(snapshot))>limits.maxBytes)throw Error('Evidence snapshot byte quota');
  return{snapshot,digest:digest(snapshot),watermark:input.watermark};
}
