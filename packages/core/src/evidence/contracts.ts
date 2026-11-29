/** Experimental derived views. None of these JSON objects carries verification authority. */
export const EVIDENCE_RULES_VERSION = 'cce-evidence-v1';
export const PREDICATES = ['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL','STATICALLY_REFERENCES','REQUIREMENT_TARGETS','CHECK_EXECUTION_RECORDED'] as const;
export type Predicate = typeof PREDICATES[number];
export type Freshness = 'CURRENT'|'STALE'|'MISSING'|'UNKNOWN';
export interface EvidenceScope { projectId:string; sessionId:string; branchId:string }
export interface EntityRef { id:string; versionId:string; kind:'CODE'|'REQUIREMENT'|'CHECK'; key:string; label:string; nativeId:string|null }
export type EvidenceBody = (
  {type:'SOURCE_SPAN';path:string;sha256:string;chunkId:string;chunkHash:string;startLine:number;endLine:number;parserVersion:string;algorithmVersion:string} |
  {type:'STATIC_RELATION';source:string;target:string;relation:string;path:string;sha256:string;resolution:'syntax'|'inferred';sourceSnapshot:string} |
  {type:'TASK_CONTRACT_REF';contractId:string;contractSha256:string;requirementId:string;clause:string} |
  {type:'LEDGER_EVENT_REF';eventId:string;recordHash:string;blobSha256:string;sequence:number} |
  {type:'CHECK_RECEIPT_REF';receiptId:string;checkId:string;contractSha256:string;sessionId:string;branchId:string;requirementIds:string[];recordedOutcome:'PASS'|'FAIL'|'UNKNOWN'}
);
export type Evidence = {id:string}&EvidenceBody;
export interface Claim {
  id:string; logicalId:string; subject:EntityRef; predicate:Predicate; object:EntityRef|null; literal:string|null;
  extraction:'DETERMINISTIC'|'STATIC_INFERENCE'; observation:'OBSERVED'|'INFERRED';
  verification:'UNVERIFIED'; evidenceIds:string[]; ruleVersion:typeof EVIDENCE_RULES_VERSION;
}
export interface Snapshot {
  schemaVersion:1;scope:EvidenceScope;sourceSnapshot:string;contractSha256:string|null;ledgerCutoff:number;
  ledgerPrefixDigest:string;extractorFingerprint:string;claims:Claim[];evidence:Evidence[];
  coverage:{completeness:'UNVERIFIED';incomplete:boolean;issues:string[];files:number;claims:number};
}
export interface RelatedCheck {id:string;checkId:string;status:'PASS'|'FAIL'|'UNKNOWN';freshness:'CURRENT'|'STALE';requirementIds:string[]}
export interface ClaimView extends Claim {
  freshness:Freshness; reasons:string[];relatedChecks:RelatedCheck[];requirementSatisfaction:'UNKNOWN';trusted:false;
}
export interface EvidenceLimits {maxClaims:number;maxChunks:number;maxEdges:number;maxBytes:number;maxSnapshots:number;maxWorkMs:number}
export interface ProjectionBinding {snapshot:string;generation:string;scope:EvidenceScope}
export interface EvidenceMetadataPage {
  status:'AVAILABLE'|'UNAVAILABLE';binding:ProjectionBinding|null;
  entries:{id:string;evidence:Evidence|null}[];omitted:number;truncated:boolean;
  completeness:'UNVERIFIED';absence:'NOT_PROVEN';historical:true;trusted:false;
}
export interface SearchRequest {text?:string;predicate?:Predicate;limit?:number;maxBytes?:number;cursor?:string;includeEvidence?:'metadata'|'source';nativeIds?:readonly string[]}
export interface SearchResult {
  status:'AVAILABLE'|'UNAVAILABLE';claims:ClaimView[];snapshot:string|null;scope:EvidenceScope;
  completeness:'UNVERIFIED';coverage:Snapshot['coverage']|null;truncated:boolean;stopReason:'complete'|'limit'|'bytes'|'work-budget'|'unavailable';
  omitted:number|null;nextCursor:string|null;sourceSnapshotCurrent:boolean;trusted:false;
  binding:ProjectionBinding|null;evidence:Evidence[];sourceBodies:{evidenceId:string;text:string}[];
  evidenceOmitted:number;bodyOmitted:number;
}
