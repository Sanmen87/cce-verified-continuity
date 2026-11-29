import type {CodeChunk,GraphEdge,GraphNode} from '../../packages/core/src/native/contracts.ts';
import type {Snapshot} from '../../packages/core/src/evidence/contracts.ts';

export const ENTITY_KINDS=['function','method','class','interface'] as const;
export type EntityKind=typeof ENTITY_KINDS[number];
export interface GoldEntity {id:string;path:string;name:string;kind:EntityKind;definitionLine:number;endLine:number;evidenceStartLine:number;role:'implementation'|'declaration-only'}
export interface GoldCall {id:string;caller:string;expression:string;occurrences:number;target:string|null;basis:'unique-static'|'unknown';rationale:string}
export interface GoldImport {path:string;module:string;targetPath:string}
export interface GoldInheritance {source:string;expression:string;target:string}
export interface Gold {
 schemaVersion:1;projectId:string;split:'dev';language:'python'|'typescript';
 annotation:{basis:'manual-from-source';nativeOutputUsed:false;blindReview:false;reviewer:string};
 entities:GoldEntity[];calls:GoldCall[];imports:GoldImport[];inheritance:GoldInheritance[];
}
export interface SourceFile {path:string;sha256:string;modulePrefix:string}
export interface Project {id:string;language:'python'|'typescript';split:'dev';license:'Apache-2.0';origin:'authored';upstreamCommit:null;directory:string;files:SourceFile[];goldPath:string;goldSha256:string}
export interface Manifest {schemaVersion:1;date:string;splitStatus:{dev:'READY';heldout:'NOT_PREPARED'};projects:Project[]}
export interface Observation {
 projectId:string;scope:{projectId:string;sessionId:string;branchId:string};
 sources:Record<string,{sha256:string;text:string}>;chunks:CodeChunk[];nodes:GraphNode[];edges:GraphEdge[];
 projection:{digest:string;semantic:Snapshot};
 producer:{index:unknown;generation:string;parserFingerprint:string;sourceSnapshot:string;coverage:Snapshot['coverage']};
}
export const entityRef=(path:string,name:string,line:number)=>`${path}::${name}@${line}`;
export const tuple=(...values:unknown[])=>JSON.stringify(values);
export function lexicalName(chunk:CodeChunk,file:SourceFile):string {
 const prefix=file.modulePrefix+'.';return chunk.qualifiedName.startsWith(prefix)?chunk.qualifiedName.slice(prefix.length):chunk.qualifiedName;
}
