import type {ContextEngine} from '../index.ts';
import {integer,boundedString} from '../config.ts';
import {containsSecret} from '../native/secrets.ts';
import {canonical,compare,digest,requireDigest,checkClaim,checkEvidence,exactKeys} from './canonical.ts';
import {buildProjection,capture,scopeOf} from './builder.ts';
import type {CodeChunk} from '../native/contracts.ts';
import {PREDICATES,type Claim,type ClaimView,type Evidence,type EvidenceLimits,type EvidenceMetadataPage,type EvidenceScope,type Freshness,type ProjectionBinding,type SearchRequest,type SearchResult,type Snapshot,type RelatedCheck} from './contracts.ts';
export type * from './contracts.ts';
const defaults:EvidenceLimits={maxClaims:2000,maxChunks:4000,maxEdges:4000,maxBytes:2097152,maxSnapshots:4,maxWorkMs:30000};
/** Explicit host-only experimental API. Does not register tools or alter recovery. */
export class EvidenceGraph {
  private engine:ContextEngine;private scope:EvidenceScope;private key:string;private limits:EvidenceLimits;
  private loadedCache:{raw:string;id:string;snapshot:Snapshot;refs:Map<string,Evidence>}|undefined;
  private constructor(engine:ContextEngine,limits:EvidenceLimits){this.engine=engine;this.scope=scopeOf(engine);this.key=digest(this.scope);this.limits=limits;}
  static open(engine:ContextEngine,options:{experimental:boolean;limits?:Partial<EvidenceLimits>}):EvidenceGraph|null{
    if(options.experimental===false)return null;
    if(options.experimental!==true)throw Error('Explicit evidence experimental opt-in required');
    if(!engine.native)throw Error('Evidence graph UNAVAILABLE: hybrid-native required');
    const limits={...defaults,...options.limits};
    for(const [k,min,max]of [['maxClaims',1,10000],['maxChunks',1,10000],['maxEdges',1,10000],['maxBytes',4096,8388608],['maxSnapshots',1,16],['maxWorkMs',1,120000]] as const)integer(limits[k],min,max);
    const db=engine.native.store.db;
    db.exec(`CREATE TABLE IF NOT EXISTS evidence_v1_snapshots(seq INTEGER PRIMARY KEY AUTOINCREMENT,scope TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,UNIQUE(scope,id));
      CREATE TABLE IF NOT EXISTS evidence_v1_heads(scope TEXT PRIMARY KEY,id TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS evidence_v1_scope ON evidence_v1_snapshots(scope,seq);`);
    return new EvidenceGraph(engine,limits);
  }
  private get db(){return this.engine.native!.store.db;}
  private assertScope(){if(digest(scopeOf(this.engine))!==this.key)throw Error('Evidence scope changed; open a separate projection');}
  async rebuild(options:{signal?:AbortSignal}={}){
    this.assertScope();const built=await buildProjection(this.engine,this.limits,options.signal);this.assertScope();
    if((await capture(this.engine)).watermark!==built.watermark)throw Error('Evidence input changed before publication');
    const db=this.db;db.exec('BEGIN IMMEDIATE');
    try{
      if(Number(db.prepare('SELECT count(*) n FROM evidence_v1_heads').get()?.n)>=16&&!db.prepare('SELECT 1 FROM evidence_v1_heads WHERE scope=?').get(this.key))throw Error('Evidence scope quota');
      db.prepare('INSERT OR IGNORE INTO evidence_v1_snapshots(scope,id,payload) VALUES(?,?,?)').run(this.key,built.digest,canonical(built.snapshot));
      db.prepare('INSERT INTO evidence_v1_heads VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET id=excluded.id').run(this.key,built.digest);
      db.prepare('DELETE FROM evidence_v1_snapshots WHERE scope=? AND id<>? AND seq NOT IN (SELECT seq FROM evidence_v1_snapshots WHERE scope=? AND id<>? ORDER BY seq DESC LIMIT ?)').run(this.key,built.digest,this.key,built.digest,this.limits.maxSnapshots-1);
      if(Number(db.prepare('SELECT coalesce(sum(length(CAST(payload AS BLOB))),0) n FROM evidence_v1_snapshots').get()?.n)>33554432)throw Error('Evidence projection byte quota');
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    return{snapshot:built.digest,coverage:built.snapshot.coverage,semanticBytes:Buffer.byteLength(canonical(built.snapshot))};
  }
  private load(id?:string):{id:string;snapshot:Snapshot;refs:Map<string,Evidence>}|null{
    this.assertScope();if(id)requireDigest(id);
    const row=id?this.db.prepare('SELECT id,payload FROM evidence_v1_snapshots WHERE scope=? AND id=?').get(this.key,id):this.db.prepare('SELECT s.id,s.payload FROM evidence_v1_snapshots s JOIN evidence_v1_heads h ON s.scope=h.scope AND s.id=h.id WHERE s.scope=?').get(this.key);
    if(!row)return null;const raw=String(row.payload);if(Buffer.byteLength(raw)>this.limits.maxBytes)throw Error('Evidence projection exceeds quota');
    if(this.loadedCache?.raw===raw&&this.loadedCache.id===row.id)return this.loadedCache;
    const snapshot=JSON.parse(raw) as Snapshot;exactKeys(snapshot,['schemaVersion','scope','sourceSnapshot','contractSha256','ledgerCutoff','ledgerPrefixDigest','extractorFingerprint','claims','evidence','coverage']);
    if(digest(snapshot)!==row.id||snapshot.schemaVersion!==1||canonical(snapshot.scope)!==canonical(this.scope)||!Array.isArray(snapshot.claims)||!Array.isArray(snapshot.evidence)||snapshot.claims.length>this.limits.maxClaims)throw Error('Corrupt evidence snapshot');
    if(snapshot.evidence.length>snapshot.claims.length*8)throw Error('Evidence count quota');
    const refs=new Set<string>();for(const e of snapshot.evidence){checkEvidence(e);refs.add(e.id);}
    for(const c of snapshot.claims){checkClaim(c);if(c.evidenceIds.some(id=>!refs.has(id)))throw Error('Missing claim evidence');}
    this.loadedCache={raw,id:String(row.id),snapshot,refs:new Map(snapshot.evidence.map(e=>[e.id,e]))};return this.loadedCache;
  }
  exportSnapshot(){const value=this.load();return value?{digest:value.id,semantic:structuredClone(value.snapshot)}:null;}
  /** Historical references only. Binding detects a changed projection/index, not disk freshness. */
  async getEvidence(ids:readonly string[],options:{maxBytes?:number;binding?:ProjectionBinding}={}):Promise<EvidenceMetadataPage>{
    if(Object.keys(options).some(k=>!['maxBytes','binding'].includes(k)))throw Error('Unknown evidence metadata option');
    if(!Array.isArray(ids)||ids.length>128)throw Error('Evidence metadata ID limit');for(const id of ids)requireDigest(id);
    const maxBytes=integer(options.maxBytes??8192,2048,65536),loaded=this.load(),generation=this.engine.native!.store.generation();
    const binding=loaded?{snapshot:loaded.id,generation,scope:structuredClone(this.scope)}:null;
    if(options.binding&&canonical(options.binding)!==canonical(binding))throw Error('Stale or foreign metadata binding');
    const unique=[...new Set(ids)],result:EvidenceMetadataPage={status:loaded?'AVAILABLE':'UNAVAILABLE',binding,entries:[],omitted:unique.length,truncated:unique.length>0,completeness:'UNVERIFIED',absence:'NOT_PROVEN',historical:true,trusted:false};
    if(loaded)for(const id of unique){const entry={id,evidence:loaded.refs.get(id)??null};if(Buffer.byteLength(canonical({...result,entries:[...result.entries,entry]}))>maxBytes-64)break;result.entries.push(entry);}
    result.omitted=unique.length-result.entries.length;result.truncated=result.omitted>0;
    if(Buffer.byteLength(canonical(result))>maxBytes)throw Error('Evidence metadata byte limit');
    this.assertScope();if(this.engine.native!.store.generation()!==generation||this.load()?.id!==loaded?.id)throw Error('Metadata generation changed');
    return structuredClone(result);
  }
  private async view(c:Claim,s:Snapshot,current:Awaited<ReturnType<typeof capture>>,verified=new Map<string,Promise<CodeChunk>>()):Promise<ClaimView>{
    const reasons:string[]=[],states:Freshness[]=[],refs=s.evidence.filter(e=>c.evidenceIds.includes(e.id));
    if(s.extractorFingerprint!==this.engine.native!.index.extractorFingerprint()){states.push('STALE');reasons.push('EXTRACTOR_CHANGED_REVALIDATE');}
    for(const e of refs){
      if(e.type==='SOURCE_SPAN'){
        try{const source=current.sources.get(e.path)??await this.engine.workspace.read(e.path,this.engine.config.retrieval.maxFileBytes);
          if(!Object.hasOwn(current.binding.files,e.path))throw Error('Excluded source');
          if(source.sha256!==e.sha256){states.push('STALE');reasons.push('SOURCE_SHA_CHANGED');continue;}
          const chunk=this.engine.native!.store.chunk(e.chunkId);if(!chunk){states.push('UNKNOWN');reasons.push('CHUNK_UNAVAILABLE');continue;}
          let promise=verified.get(chunk.id);if(!promise){promise=this.engine.native!.index.fresh(chunk);verified.set(chunk.id,promise);}const actual=await promise;
          if(actual.chunkHash!==e.chunkHash||actual.startLine!==e.startLine||actual.endLine!==e.endLine||actual.parserVersion!==e.parserVersion||actual.algorithmVersion!==e.algorithmVersion)throw Error('AST binding changed');
          if(c.predicate==='CONTAINS_CALL'&&!actual.syntax.calls.some(call=>call.callee===c.literal)||c.predicate==='DECLARES_FUNCTION'&&actual.qualifiedName!==c.literal)throw Error('Unsupported structural claim');
          if(containsSecret(source.text))throw Error('Redacted source');states.push('CURRENT');
        }catch(error){const code=(error as NodeJS.ErrnoException).code;states.push(code==='ENOENT'?'MISSING':'UNKNOWN');reasons.push(code==='ENOENT'?'SOURCE_MISSING':'SOURCE_UNAVAILABLE_OR_INVALID');}
      }else if(e.type==='STATIC_RELATION'){
        if(e.sourceSnapshot!==current.sourceSnapshot){states.push('STALE');reasons.push('DEPENDENCY_SNAPSHOT_CHANGED_REVALIDATE');}else states.push('CURRENT');
      }else if(e.type==='TASK_CONTRACT_REF'||e.type==='CHECK_RECEIPT_REF'){
        if(e.contractSha256!==current.contractSha256){states.push('STALE');reasons.push('CONTRACT_CHANGED');}else states.push('CURRENT');
      }else if(e.type==='LEDGER_EVENT_REF'){
        try{const original=await this.engine.lifecycle!.ledger.original(this.scope.sessionId,this.scope.branchId,e.eventId);if(original.event.recordHash!==e.recordHash||original.event.blobSha256!==e.blobSha256||original.event.sequence>s.ledgerCutoff)throw Error('Ledger binding changed');states.push('CURRENT');}catch{states.push('UNKNOWN');reasons.push('LEDGER_ORIGINAL_UNAVAILABLE');}
      }
    }
    const admitted=new Set(s.evidence.flatMap(e=>e.type==='CHECK_RECEIPT_REF'&&e.sessionId===this.scope.sessionId&&e.branchId===this.scope.branchId?[e.receiptId]:[]));
    const tracker=this.engine.quality?.tracker,relatedChecks:RelatedCheck[]=[];
    if(tracker&&tracker.contractSha256===s.contractSha256&&canonical(current.scope)===canonical(s.scope)){
      for(const r of tracker.inspectReceipts(current.binding))if(admitted.has(r.id)&&(c.subject.kind==='REQUIREMENT'?r.requirementIds.includes(c.subject.key):refs.some(e=>e.type==='CHECK_RECEIPT_REF'&&e.receiptId===r.id)))relatedChecks.push({id:r.id,checkId:r.checkId,status:r.status,freshness:r.freshness as 'CURRENT'|'STALE',requirementIds:r.requirementIds});
    }
    if(refs.some(e=>e.type==='CHECK_RECEIPT_REF')&&!relatedChecks.length)reasons.push('HISTORICAL_RECEIPT_NOT_LIVE_AUTHORITY');
    if(c.predicate==='CHECK_EXECUTION_RECORDED'){if(!relatedChecks.length)states.push('UNKNOWN');else if(relatedChecks.some(r=>r.freshness==='STALE'))states.push('STALE');}
    const freshness:Freshness=states.includes('MISSING')?'MISSING':states.includes('STALE')?'STALE':states.includes('UNKNOWN')||!states.length?'UNKNOWN':'CURRENT';
    return{...c,freshness,reasons:[...new Set(reasons)],relatedChecks,requirementSatisfaction:'UNKNOWN',trusted:false};
  }
  async search(request:SearchRequest={}):Promise<SearchResult>{
    if(Object.keys(request).some(k=>!['text','predicate','limit','maxBytes','cursor','includeEvidence','nativeIds'].includes(k)))throw Error('Unknown evidence query field');
    const started=performance.now(),limit=integer(request.limit??20,1,50),maxBytes=integer(request.maxBytes??32768,2048,65536),query=request.text===undefined?'':boundedString(request.text,512).trim().toLowerCase();
    if(request.predicate&&!PREDICATES.includes(request.predicate))throw Error('Unknown evidence predicate');
    if(request.includeEvidence!==undefined&&!['metadata','source'].includes(request.includeEvidence))throw Error('Unknown evidence inclusion mode');
    if(request.nativeIds!==undefined&&(!Array.isArray(request.nativeIds)||request.nativeIds.length>20))throw Error('Native seed limit');
    for(const id of request.nativeIds??[])requireDigest(id);const nativeIds=new Set(request.nativeIds??[]);
    const loaded=this.load(),empty:SearchResult={status:'UNAVAILABLE',claims:[],snapshot:null,scope:structuredClone(this.scope),completeness:'UNVERIFIED',coverage:null,truncated:false,stopReason:'unavailable',omitted:null,nextCursor:null,sourceSnapshotCurrent:false,trusted:false,binding:null,evidence:[],sourceBodies:[],evidenceOmitted:0,bodyOmitted:0};if(!loaded)return empty;
    const {snapshot:s,id}=loaded,current=await capture(this.engine,undefined,true),queryHash=digest([query,request.predicate??null,request.includeEvidence??null,[...nativeIds].sort(compare)]),verified=new Map<string,Promise<CodeChunk>>();let after='';
    if(request.cursor){if(request.cursor.length>1024)throw Error('Invalid evidence cursor');const cursor=JSON.parse(Buffer.from(request.cursor,'base64url').toString('utf8')) as {scope:string;snapshot:string;after:string;query:string;watermark:string};
      if(cursor.scope!==this.key||cursor.snapshot!==id||cursor.query!==queryHash||cursor.watermark!==current.watermark)throw Error('Stale or foreign evidence cursor');requireDigest(cursor.after);after=cursor.after;}
    const candidates=s.claims.filter(c=>(!request.predicate||c.predicate===request.predicate)&&((!query&&request.nativeIds===undefined)||Boolean(c.subject.nativeId&&nativeIds.has(c.subject.nativeId)||c.object?.nativeId&&nativeIds.has(c.object.nativeId))||Boolean(query&&[c.subject.label,c.object?.label??'',c.literal??'',c.predicate].join(' ').toLowerCase().includes(query)))).sort((a,b)=>compare(a.id,b.id));
    const result:SearchResult={...empty,status:'AVAILABLE',snapshot:id,coverage:s.coverage,stopReason:'complete',omitted:0,sourceSnapshotCurrent:s.sourceSnapshot===current.sourceSnapshot,binding:{snapshot:id,generation:this.engine.native!.store.generation(),scope:structuredClone(this.scope)}};
    let last=after;
    for(const c of candidates.filter(c=>compare(c.id,after)>0)){
      if(result.claims.length>=limit){result.stopReason='limit';break;}
      if(performance.now()-started>this.limits.maxWorkMs){result.stopReason='work-budget';break;}
      const value=await this.view(c,s,current,verified);
      if(Buffer.byteLength(canonical({...result,claims:[...result.claims,value]}))>maxBytes-1024){result.stopReason='bytes';break;}
      result.claims.push(value);last=c.id;
    }
    result.omitted=candidates.filter(c=>compare(c.id,last)>0).length;result.truncated=result.omitted>0;
    if(result.truncated&&last&&last!==after)result.nextCursor=Buffer.from(canonical({scope:this.key,snapshot:id,after:last,query:queryHash,watermark:current.watermark})).toString('base64url');
    if(request.includeEvidence){
      const ids=[...new Set(result.claims.flatMap(c=>c.evidenceIds))];
      for(const eid of ids){const e=loaded.refs.get(eid)!;if(Buffer.byteLength(canonical({...result,evidence:[...result.evidence,e]}))>maxBytes-128){result.evidenceOmitted++;continue;}result.evidence.push(e);}
      if(request.includeEvidence==='source')for(const e of result.evidence){if(e.type!=='SOURCE_SPAN'||!result.claims.some(c=>c.freshness==='CURRENT'&&c.evidenceIds.includes(e.id)))continue;
        const source=current.sources.get(e.path);if(!source||source.sha256!==e.sha256||containsSecret(source.text))throw Error('Source body binding changed');
        const body={evidenceId:e.id,text:source.text.split('\n').slice(e.startLine-1,e.endLine).join('\n')};
        if(Buffer.byteLength(canonical({...result,sourceBodies:[...result.sourceBodies,body]}))>maxBytes-128){result.bodyOmitted++;continue;}result.sourceBodies.push(body);
      }
    }
    if(result.evidenceOmitted||result.bodyOmitted){result.truncated=true;result.stopReason='bytes';}
    if((await capture(this.engine)).watermark!==current.watermark)throw Error('Evidence input changed during query');this.assertScope();
    if(this.load()?.id!==id)throw Error('Projection changed during query');
    if(Buffer.byteLength(canonical(result))>maxBytes)throw Error('Evidence response byte limit');return structuredClone(result);
  }
  async expand(evidenceId:string,maxBytes=8192){
    requireDigest(evidenceId);integer(maxBytes,2048,65536);const loaded=this.load();if(!loaded)throw Error('Evidence graph UNAVAILABLE');
    const e=loaded.refs.get(evidenceId);if(!e)throw Error('Evidence not found in this scope');const before=await capture(this.engine,undefined,true);
    let body:unknown=e;
    if(e.type==='SOURCE_SPAN'){
      const source=before.sources.get(e.path)??await this.engine.workspace.read(e.path,this.engine.config.retrieval.maxFileBytes);if(!Object.hasOwn(before.binding.files,e.path))throw Error('Excluded evidence source');
      if(source.sha256!==e.sha256||containsSecret(source.text))throw Error('Stale or redacted source evidence');
      const c=this.engine.native!.store.chunk(e.chunkId);if(!c)throw Error('Missing evidence chunk');const actual=await this.engine.native!.index.fresh(c);if(actual.chunkHash!==e.chunkHash||actual.startLine!==e.startLine||actual.endLine!==e.endLine)throw Error('Evidence AST changed');
      body={...e,text:source.text.split('\n').slice(e.startLine-1,e.endLine).join('\n')};
    }else if(e.type==='LEDGER_EVENT_REF'){
      const original=await this.engine.lifecycle!.ledger.original(this.scope.sessionId,this.scope.branchId,e.eventId,maxBytes);if(original.event.recordHash!==e.recordHash||containsSecret(original.text))throw Error('Ledger evidence unavailable');body={...e,text:original.text,historical:true};
    }
    if(Buffer.byteLength(canonical(body))>maxBytes)throw Error('Evidence expansion byte limit');
    if((await capture(this.engine)).watermark!==before.watermark)throw Error('Evidence changed during expansion');this.assertScope();if(this.load()?.id!==loaded.id)throw Error('Projection changed during expansion');return structuredClone({evidence:body,trusted:false,verification:'UNVERIFIED' as const});
  }
  timeline(logicalId:string){requireDigest(logicalId);this.assertScope();const rows=this.db.prepare('SELECT id FROM evidence_v1_snapshots WHERE scope=? ORDER BY seq DESC LIMIT ?').all(this.key,this.limits.maxSnapshots);return structuredClone({coverage:'RETAINED_DERIVED_SNAPSHOTS_ONLY' as const,reconstructsExpiredHistory:false,versions:rows.flatMap(r=>{const loaded=this.load(String(r.id));return loaded?.snapshot.claims.filter(c=>c.logicalId===logicalId).map(c=>({snapshot:loaded.id,claim:c,ledgerCutoff:loaded.snapshot.ledgerCutoff,sourceSnapshot:loaded.snapshot.sourceSnapshot}))??[];})});}
}
