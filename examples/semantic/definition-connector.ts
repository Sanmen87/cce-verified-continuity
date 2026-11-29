import {sha256} from '../../packages/core/src/index.ts';
import type {AnalysisRequest,SemanticProvider} from '../../packages/core/src/index.ts';
/** Implement this transport in trusted host code; it must not execute project commands implicitly. */
export interface DefinitionClient {
 id:string;version:string;optionsSha256:string;
 definitions(request:Readonly<AnalysisRequest>,signal:AbortSignal):Promise<Array<{
  name:string;kind:string;path:string;sha256:string;startLine:number;endLine:number;hasBody?:boolean;
 }>>;
}
/** Example normalizer, not a supplied SCIP/LSP transport or an independent analyzer. */
export function createDefinitionConnector(client:DefinitionClient):SemanticProvider{
 return{
  id:client.id,version:'definition-connector-v0',
  analysisFingerprint:sha256(JSON.stringify([client.id,client.version,client.optionsSha256])),
  capabilities:{languages:['typescript'],definitions:true,references:false,callResolution:false,inheritance:false,bindings:false},
  async analyze(request,signal){
   const rows=await client.definitions(request,signal);
   return{status:'COMPLETE',diagnostics:[],facts:rows.map(row=>({
    kind:'DEFINITION',name:row.name,entityKind:row.kind,
    source:{path:row.path,sha256:row.sha256,startLine:row.startLine,endLine:row.endLine},
    role:row.hasBody===true?'IMPLEMENTATION':row.hasBody===false?'DECLARATION_ONLY':'UNKNOWN',
   }))};
  },
 };
}
