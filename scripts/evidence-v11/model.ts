export type Arm='current'|'combined'|'projection'|'source-aware';
export type Phase='fresh'|'edited'|'restarted'|'missing-source'|'missing-original';
export interface QueryInput {kind:'definition'|'text'|'calls'|'relation'|'requirement'|'check';text:string;path?:string}
export interface Query extends QueryInput {id:string;split:'dev'|'heldout';phase:Phase;required:string[];freshness?:string;liveStatus?:string;historyAvailable?:boolean;mustBeEmpty?:boolean}
export interface Proof {path:string;symbol:string;startLine:number;endLine:number;sha256:string;text:string}
export interface CheckView {checkId:string;liveStatus:'PASS'|'FAIL'|'UNKNOWN';recordedOutcome:'PASS'|'FAIL'|'UNKNOWN';historyAvailable:boolean;receiptId:string|null}
export interface Item {key:string;kind:'source'|'call'|'relation'|'requirement'|'check';freshness:'CURRENT'|'STALE'|'MISSING'|'UNKNOWN';proof:Proof|null;check:CheckView|null;verification:'UNVERIFIED';satisfaction:'UNKNOWN';sourceAvailable?:boolean}
export interface Reply {items:Item[];rawBytes:number;warnings:string[];nativeSeedIds?:string[];projectionResponses?:import('../../packages/core/src/evidence/contracts.ts').SearchResult[]}
export interface Packed {completeness:'UNVERIFIED';absence:'NOT_PROVEN';items:Item[];omitted:number}
export interface SourceGold {path:string;symbol:string;startLine:number;endLine:number}
export interface Truth {sources:SourceGold[];supportedKeys:string[];files:Record<string,{text:string;sha256:string}>;live:Record<string,{status:string;freshness:string;checkId?:string;requirementIds?:string[]}>;historyAvailable:boolean}
