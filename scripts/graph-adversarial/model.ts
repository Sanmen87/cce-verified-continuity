import type {Gold,GoldCall,Observation,Project} from '../graph-quality/model.ts';

export const CLASSES=['shadowing','imports-exports','methods','dynamic-calls','identity','freshness'] as const;
export type Category=typeof CLASSES[number];
export interface Call extends GoldCall {category:Category}
export interface StageGold extends Omit<Gold,'schemaVersion'|'split'|'annotation'|'calls'> {
 schemaVersion:2;split:'heldout';stageId:string;calls:Call[];
}
export interface File {path:string;modulePrefix:string;sha256:string;artifact:string}
export interface Stage {id:string;files:File[];goldPath:string;goldSha256:string;transition:null|{kind:'rename'|'move'|'delete'|'recreate'|'dependency-change';unchanged:string[];absent:string[]}}
export interface Case {id:string;language:'python'|'typescript';categories:Category[];stages:Stage[]}
export interface Manifest {
 schemaVersion:2;split:'heldout';date:string;origin:'authored';license:'Apache-2.0';authorId:string;
 status:'PREPARED_UNREVIEWED';reviewPath:string;cases:Case[];
 thresholds:{resolvedPrecision:1;eligibleRecall:0.8;claimSupportPrecision:1;unsafeGuesses:0;authorityViolations:0;minEligible:20;minUnknown:12};
}
export interface Review {schemaVersion:1;corpusDigest:string;status:'PENDING'|'ACCEPTED'|'CHANGES_REQUESTED';reviewerId:string|null;producerOutputsSeen:boolean|null;scope:string[];findings:unknown[]}
export interface LoadedStage {stage:Stage;gold:StageGold;sources:Record<string,{text:string;sha256:string}>}
export interface LoadedCase {spec:Case;stages:LoadedStage[]}
export interface Loaded {manifest:Manifest;cases:LoadedCase[];review:Review;corpusDigest:string}
export type {Observation};

// Adapt only the shape for the frozen v1 evaluator. Corpus remains heldout/version 2 on disk.
export function legacyGold(g:StageGold):Gold {
 const {stageId:_stage,schemaVersion:_version,calls,...rest}=g;
 return{...rest,schemaVersion:1,split:'dev',annotation:{basis:'manual-from-source',nativeOutputUsed:false,blindReview:false,reviewer:'shape adapter; review tracked separately'},calls:calls.map(({category:_category,...call})=>call)};
}
export function legacyProject(c:Case,s:Stage):Project {
 return{id:c.id,language:c.language,split:'dev',license:'Apache-2.0',origin:'authored',upstreamCommit:null,directory:'.',files:s.files.map(({artifact:_artifact,...f})=>f),goldPath:s.goldPath,goldSha256:s.goldSha256};
}
