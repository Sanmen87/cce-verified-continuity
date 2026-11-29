// Trusted deterministic clients; no access to queries.required or scorer/gold files.
import {ContextEngine,EvidenceGraph,type CodeChunk} from '../../packages/core/src/index.ts';
import {canonical} from '../../packages/core/src/evidence/canonical.ts';
import type {Arm,CheckView,Item,Proof,QueryInput,Reply} from './model.ts';
import {byNativeRank} from './order.ts';
const key=(p:string,s:string)=>p+'#'+s;
const base=(kind:Item['kind'],id:string):Item=>({kind,key:id,freshness:'UNKNOWN',proof:null,check:null,verification:'UNVERIFIED',satisfaction:'UNKNOWN'});
async function proof(engine:ContextEngine,c:CodeChunk):Promise<Proof>{const source=await engine.workspace.read(c.path,engine.config.retrieval.maxFileBytes);if(source.sha256!==c.fileHash)throw Error('Raced benchmark source');return{path:c.path,symbol:c.name,startLine:c.startLine,endLine:c.endLine,sha256:source.sha256,text:source.text.split('\n').slice(c.startLine-1,c.endLine).join('\n')};}
const callable=(c:CodeChunk)=>['function','method'].includes(c.kind);
async function nativeCheck(engine:ContextEngine,checkId:string):Promise<Item[]> {
  const life=engine.lifecycle!,rows=life.ledger.list(engine.sessionId,life.branchId,{limit:1024}).filter(e=>e.kind==='TEST_EXECUTED'&&e.origin==='host'),binding=await engine.quality!.binding(),live=engine.quality!.tracker!.inspectReceipts(binding);
  for(const event of rows.reverse()){
    let value:Record<string,unknown>|null=null;try{value=JSON.parse((await life.ledger.original(engine.sessionId,life.branchId,event.id)).text) as Record<string,unknown>;}catch{}
    if(value&&value.checkId!==checkId)continue;
    const r=value?live.find(r=>r.id===value!.receiptId):undefined,item=base('check','check:'+checkId);
    item.freshness=r?(r.freshness==='CURRENT'?'CURRENT':'STALE'):'UNKNOWN';item.check={checkId,recordedOutcome:value?.status==='PASS'?'PASS':'UNKNOWN',historyAvailable:Boolean(value),liveStatus:r?.status??'UNKNOWN',receiptId:r?.id??null};return[item];
  }return[];
}
async function native(engine:ContextEngine,q:QueryInput):Promise<Reply>{
  const items:Item[]=[],warnings:string[]=[],nativeSeedIds:string[]=[];let rawBytes=0;
  if(q.kind==='check')return{items:await nativeCheck(engine,q.text),rawBytes:0,warnings};
  if(q.path){try{await engine.workspace.read(q.path,engine.config.retrieval.maxFileBytes);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return{items:[{...base('source','source:'+key(q.path,q.text)),freshness:'MISSING'}],rawBytes:0,warnings};throw e;}}
  if(q.kind==='definition'||q.kind==='text'){
    const result=await engine.searchCode(q.text,q.path?{path:q.path}:{});rawBytes=Buffer.byteLength(canonical(result));
    for(const hit of result.hits.slice(0,20)){const c=hit.chunkId?engine.native!.store.chunk(hit.chunkId):null;if(!c||!callable(c)||q.kind==='definition'&&c.name!==q.text)continue;nativeSeedIds.push(c.id);items.push({...base('source','source:'+key(c.path,c.name)),freshness:'CURRENT',proof:await proof(engine,c)});}
  }else if(q.kind==='requirement'){
    const r=engine.quality!.tracker!.contract.requirements.find(r=>r.id===q.text);if(!r)return{items,rawBytes,warnings};await engine.native!.index.refresh();
    const state=await engine.lifecycle!.taskState();rawBytes=Buffer.byteLength(canonical(state));
    const live=engine.quality!.tracker!.inspectReceipts(await engine.quality!.binding()).filter(c=>c.requirementIds.includes(r.id));
    for(const c of engine.native!.store.chunks())if(callable(c)&&r.needs.some(n=>(!n.path||n.path===c.path)&&(!n.symbol||n.symbol===c.name||n.symbol===c.qualifiedName))){const i={...base('requirement','requirement:'+q.text+'#'+key(c.path,c.name)),freshness:'CURRENT' as const,proof:await proof(engine,c)};const l=live[0];if(l)i.check={checkId:l.checkId,recordedOutcome:l.historicalStatus,liveStatus:l.status,historyAvailable:true,receiptId:l.id};items.push(i);}
  }else{
    await engine.native!.index.refresh();const chunks=engine.native!.store.chunks().filter(c=>callable(c)&&(!q.path||q.path===c.path));
    if(q.kind==='calls'){rawBytes=Buffer.byteLength(canonical(chunks));for(const c of chunks)if(c.syntax.calls.some(call=>call.callee===q.text))items.push({...base('call','call:'+key(c.path,c.name)+'#'+q.text),freshness:'CURRENT',proof:await proof(engine,c)});}
    else if(q.kind==='relation'){
      const seeds=chunks.filter(c=>c.name===q.text).map(c=>c.id),r=await engine.native!.graphQuery.execute({mode:'selective',direction:'outgoing',relations:['CALLS'],seeds,maxDepth:1,maxNodes:16,maxEdges:32,maxBonusChunks:0,intent:'relationship',reason:'Frozen explicit relation request'});rawBytes=Buffer.byteLength(canonical(r));
      for(const edge of r.edges){const c=engine.native!.store.chunk(edge.source),target=engine.native!.store.chunk(edge.target);if(!c||!target||!callable(c))continue;items.push({...base('relation','relation:'+key(c.path,c.name)+'#'+key(target.path,target.name)),freshness:'CURRENT',proof:await proof(engine,c)});}
    }
  }return{items:items.slice(0,20),rawBytes,warnings,nativeSeedIds:nativeSeedIds.slice(0,3)};
}
async function projected(engine:ContextEngine,graph:EvidenceGraph,q:QueryInput,nativeIds?:string[]):Promise<Reply>{
  const predicate=q.kind==='definition'||q.kind==='text'?'DECLARES_FUNCTION':q.kind==='calls'?'CONTAINS_CALL':q.kind==='relation'?'STATICALLY_REFERENCES':q.kind==='requirement'?'REQUIREMENT_TARGETS':'CHECK_EXECUTION_RECORDED';
  const text=q.kind==='requirement'?engine.quality!.tracker!.contract.requirements.find(r=>r.id===q.text)?.clause??q.text:q.text;
  const result=await graph.search({text,predicate,limit:50,maxBytes:65536,includeEvidence:'source',...(nativeIds?{nativeIds}:{})}),items:Item[]=[],warnings=[...result.coverage?.issues??[]];
  if(result.evidenceOmitted)warnings.push('metadata-budget');if(result.bodyOmitted)warnings.push('source-body-budget');
  for(const c of byNativeRank(result.claims,nativeIds)){
    const refs=result.evidence.filter(e=>c.evidenceIds.includes(e.id)),span=refs.find(e=>e.type==='SOURCE_SPAN');
    if(q.path&&span?.type==='SOURCE_SPAN'&&span.path!==q.path)continue;
    const nativeId=c.subject.nativeId??c.object?.nativeId,chunk=nativeId?engine.native!.store.chunk(nativeId):null;
    const name=chunk?.name??(c.subject.kind==='CODE'?c.subject.label:c.object?.label??'').split('::').at(-1)!.split('.').at(-1)!;
    if(q.kind!=='check'&&(!span||span.type!=='SOURCE_SPAN'||chunk&&!callable(chunk)||q.kind==='definition'&&name!==q.text))continue;
    let item:Item;
    if(q.kind==='check'){
      const receipt=refs.find(e=>e.type==='CHECK_RECEIPT_REF');if(!receipt||receipt.type!=='CHECK_RECEIPT_REF')continue;
      const history=refs.find(e=>e.type==='LEDGER_EVENT_REF'),available=Boolean(history)&&!c.reasons.includes('LEDGER_ORIGINAL_UNAVAILABLE');if(!available)warnings.push('original-unavailable');
      const l=c.relatedChecks[0],check:CheckView={checkId:receipt.checkId,liveStatus:l?.status??'UNKNOWN',recordedOutcome:available?receipt.recordedOutcome:'UNKNOWN',historyAvailable:available,receiptId:l?.id??null};item={...base('check','check:'+receipt.checkId),freshness:c.freshness,check};
    }else{
      const p=span!.type==='SOURCE_SPAN'?span!:null;if(!p)continue;const k=key(p.path,name);
      if(q.kind==='calls'&&c.literal!==q.text)continue;
      if(q.kind==='relation'){
        if(!c.literal?.startsWith('CALLS:')||!c.object?.nativeId)continue;const target=engine.native!.store.chunk(c.object.nativeId);if(!target)continue;item=base('relation','relation:'+k+'#'+key(target.path,target.name));
      }else item=base(q.kind==='requirement'?'requirement':q.kind==='calls'?'call':'source',q.kind==='requirement'?'requirement:'+q.text+'#'+k:q.kind==='calls'?'call:'+k+'#'+q.text:'source:'+k);
      item.freshness=c.freshness;
      if(c.freshness==='CURRENT'){const body=result.sourceBodies.find(b=>b.evidenceId===p.id);if(body)item.proof={path:p.path,symbol:name,startLine:p.startLine,endLine:p.endLine,sha256:p.sha256,text:body.text};else{item.freshness='UNKNOWN';warnings.push('source-body-unavailable');}}
      if(q.kind==='requirement'){const l=c.relatedChecks[0];if(l)item.check={checkId:l.checkId,liveStatus:l.status,recordedOutcome:'UNKNOWN',historyAvailable:true,receiptId:l.id};}
    }item.verification=c.verification;item.satisfaction=c.requirementSatisfaction;item.sourceAvailable=item.proof!==null;items.push(item);
  }return{items:items.slice(0,20),rawBytes:Buffer.byteLength(canonical(result)),warnings,projectionResponses:[result],nativeSeedIds:[...(nativeIds??[])]};
}
export async function retrieve(engine:ContextEngine,graph:EvidenceGraph|null,arm:Arm,q:QueryInput):Promise<Reply>{
  if(arm==='current')return native(engine,q);
  if(arm==='projection')return projected(engine,graph!,q);
  if(arm==='source-aware'){if(q.kind!=='text')return projected(engine,graph!,q);const seeds=await native(engine,q),answer=await projected(engine,graph!,q,seeds.nativeSeedIds);answer.rawBytes+=seeds.rawBytes;return answer;}
  const a=await native(engine,q),b=await projected(engine,graph!,q,a.nativeSeedIds?.length?a.nativeSeedIds:undefined);
  const map=new Map<string,Item>();for(const item of [...a.items,...b.items]){const old=map.get(item.key);if(!old||old.freshness!=='CURRENT'&&item.freshness==='CURRENT')map.set(item.key,item);}
  // Native FTS seeds are expanded together in one guarded projection operation.
  return{items:[...map.values()].slice(0,20),rawBytes:a.rawBytes+b.rawBytes,warnings:[...new Set([...a.warnings,...b.warnings])],projectionResponses:b.projectionResponses??[],nativeSeedIds:b.nativeSeedIds??[]};
}
