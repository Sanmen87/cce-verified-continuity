/** Diagnostic SDK v0. Facts describe static analysis; they carry no verification authority. */
export const SEMANTIC_CONTRACT_VERSION='cce-semantic-v0';
export interface SemanticCapabilities {
 languages:readonly string[];
 definitions:boolean;references:boolean;callResolution:boolean;inheritance:boolean;bindings:boolean;
}
export interface SemanticSource {path:string;sha256:string;text:string}
/** Inclusive 1-based line range; not a claim of an exact callsite/column range. */
export interface SemanticSpan {path:string;sha256:string;startLine:number;endLine:number}
export type SemanticNamespace='VALUE'|'TYPE'|'BOTH';
export type SemanticFact=
 |{kind:'DEFINITION';name:string;entityKind:string;source:SemanticSpan;role:'IMPLEMENTATION'|'DECLARATION_ONLY'|'UNKNOWN'}
 |{kind:'REFERENCE';name:string;source:SemanticSpan;target:SemanticSpan|null;namespace:SemanticNamespace}
 |{kind:'BINDING';name:string;source:SemanticSpan;scopeId:string;bindingKind:'PARAMETER'|'LOCAL'|'LOOP'|'IMPORT';namespace:SemanticNamespace}
 |{kind:'RELATION';subject:string;expression:string;relation:'CALLS'|'REFERENCES'|'INHERITS';source:SemanticSpan;target:SemanticSpan|null;resolution:'STATIC_RESOLVED'|'STATIC_INFERRED'|'UNKNOWN'};
export interface SemanticDiagnostic {code:string;severity:'info'|'warning'|'error'}
export interface AnalysisRequest {
 contractVersion:typeof SEMANTIC_CONTRACT_VERSION;projectId:string;
 sources:readonly SemanticSource[];
 sourceSnapshot:string;
 /** Caller-supplied semantic inputs, e.g. compiler options/dependency identities. Not executed. */
 analysisConfigSha256:string;
 limits:{maxFacts:number;maxResultBytes:number};
}
export interface SemanticResult {
 status:'COMPLETE'|'PARTIAL'|'UNAVAILABLE';
 facts:SemanticFact[];diagnostics:SemanticDiagnostic[];
}
export interface SemanticProvider {
 readonly id:string;readonly version:string;
 /** Includes analyzer version/options, not just this wrapper's version. */
 readonly analysisFingerprint:string;
 readonly capabilities:SemanticCapabilities;
 analyze(request:Readonly<AnalysisRequest>,signal:AbortSignal):Promise<SemanticResult>;
}
export interface SemanticObservation {
 providerId:string;providerVersion:string|null;
 status:SemanticResult['status']|'TIMEOUT'|'ERROR'|'INVALID'|'STALE';
 identity:{contractVersion:string;projectId:string;sourceSnapshot:string;analysisConfigSha256:string;analysisFingerprint:string|null};
 facts:SemanticFact[];diagnostics:SemanticDiagnostic[];
 mode:'observe';observation:'INFERRED';verification:'UNVERIFIED';trusted:false;
}
export interface SemanticObservationReport {
 status:'DISABLED'|'OBSERVED';mode:'observe';providers:SemanticObservation[];
}
