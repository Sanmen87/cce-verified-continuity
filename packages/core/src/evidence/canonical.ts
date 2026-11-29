import {sha256} from '../workspace.ts';
import {PREDICATES,EVIDENCE_RULES_VERSION,type Claim,type Evidence,type EvidenceBody} from './contracts.ts';
export const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
export function canonical(value:unknown):string {
  if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>compare(a,b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
  throw Error('Unsupported canonical value');
}
export const digest=(value:unknown)=>sha256(canonical(value));
export function requireDigest(value:unknown):asserts value is string {if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('Invalid evidence digest');}
export function evidence(input:EvidenceBody):Evidence{return{id:digest(input),...input};}
export function exactKeys(value:object,keys:readonly string[]){if(Object.keys(value).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(value,k)))throw Error('Invalid schema fields/authority');}
function entity(value:Claim['subject']){
  exactKeys(value,['id','versionId','kind','key','label','nativeId']);requireDigest(value.id);requireDigest(value.versionId);
  if(!['CODE','REQUIREMENT','CHECK'].includes(value.kind)||typeof value.key!=='string'||value.key.length>4096||typeof value.label!=='string'||value.label.length>8192||value.nativeId!==null&&typeof value.nativeId!=='string')throw Error('Invalid entity schema');
}
export function checkEvidence(e:Evidence){
  const fields={SOURCE_SPAN:['path','sha256','chunkId','chunkHash','startLine','endLine','parserVersion','algorithmVersion'],STATIC_RELATION:['source','target','relation','path','sha256','resolution','sourceSnapshot'],TASK_CONTRACT_REF:['contractId','contractSha256','requirementId','clause'],LEDGER_EVENT_REF:['eventId','recordHash','blobSha256','sequence'],CHECK_RECEIPT_REF:['receiptId','checkId','contractSha256','sessionId','branchId','requirementIds','recordedOutcome']};
  if(!Object.hasOwn(fields,e.type))throw Error('Invalid evidence type');exactKeys(e,['id','type',...fields[e.type]]);requireDigest(e.id);const {id,...body}=e;if(id!==digest(body))throw Error('Invalid evidence digest');
  if(e.type==='SOURCE_SPAN'){
    for(const v of [e.sha256,e.chunkId,e.chunkHash])requireDigest(v);
    if(typeof e.path!=='string'||e.path.length>1024||!Number.isSafeInteger(e.startLine)||!Number.isSafeInteger(e.endLine)||e.startLine<1||e.endLine<e.startLine||typeof e.parserVersion!=='string'||typeof e.algorithmVersion!=='string')throw Error('Invalid source evidence');
  }else if(e.type==='LEDGER_EVENT_REF'){for(const v of [e.eventId,e.recordHash,e.blobSha256])requireDigest(v);if(!Number.isSafeInteger(e.sequence)||e.sequence<1)throw Error('Invalid ledger reference');}
  else if(e.type==='CHECK_RECEIPT_REF'){requireDigest(e.contractSha256);if(!['PASS','FAIL','UNKNOWN'].includes(e.recordedOutcome)||!Array.isArray(e.requirementIds)||e.requirementIds.length>64||e.requirementIds.some(r=>typeof r!=='string')||typeof e.receiptId!=='string'||typeof e.checkId!=='string'||typeof e.sessionId!=='string'||typeof e.branchId!=='string')throw Error('Invalid receipt reference');}
  else if(e.type==='TASK_CONTRACT_REF'){requireDigest(e.contractSha256);if(typeof e.clause!=='string'||e.clause.length>4096||typeof e.requirementId!=='string'||typeof e.contractId!=='string')throw Error('Invalid contract reference');}
  else{requireDigest(e.sha256);requireDigest(e.sourceSnapshot);if(!['syntax','inferred'].includes(e.resolution)||typeof e.path!=='string'||typeof e.source!=='string'||typeof e.target!=='string'||typeof e.relation!=='string')throw Error('Invalid static relation');}
}
export function checkClaim(claim:Claim):void {
  exactKeys(claim,['id','logicalId','subject','predicate','object','literal','extraction','observation','verification','evidenceIds','ruleVersion']);entity(claim.subject);if(claim.object!==null)entity(claim.object);
  requireDigest(claim.id);requireDigest(claim.logicalId);
  if(!PREDICATES.includes(claim.predicate)||claim.ruleVersion!==EVIDENCE_RULES_VERSION||claim.verification!=='UNVERIFIED'||!['DETERMINISTIC','STATIC_INFERENCE'].includes(claim.extraction)||!['OBSERVED','INFERRED'].includes(claim.observation)||!Array.isArray(claim.evidenceIds)||!claim.evidenceIds.length||claim.evidenceIds.length>8)throw Error('Invalid claim schema/authority');
  if(claim.literal!==null&&(typeof claim.literal!=='string'||claim.literal.length>8192))throw Error('Invalid claim literal');
  for(const id of claim.evidenceIds)requireDigest(id);
  const {id,...body}=claim;if(digest(body)!==id)throw Error('Invalid claim digest');
}
