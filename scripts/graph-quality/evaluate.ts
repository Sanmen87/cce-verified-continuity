import assert from 'node:assert/strict';
import {sha256} from '../../packages/core/src/workspace.ts';
import {checkClaim,checkEvidence,digest,canonical} from '../../packages/core/src/evidence/canonical.ts';
import {ENTITY_KINDS,entityRef,lexicalName,tuple,type Gold,type Observation,type Project} from './model.ts';
import type {CodeChunk} from '../../packages/core/src/native/contracts.ts';

/** SOURCE_SPAN is line-granular; AST node text starts/ends at columns inside its boundary lines. */
export function matchesSourceSpan(source:string,chunk:Pick<CodeChunk,'text'|'startLine'|'endLine'>):boolean {
 if(!chunk.text||chunk.startLine<1||chunk.endLine<chunk.startLine)return false;
 const span=source.split('\n').slice(chunk.startLine-1,chunk.endLine).join('\n'),offset=span.indexOf(chunk.text);
 return offset>=0&&!span.slice(0,offset).includes('\n')&&!span.slice(offset+chunk.text.length).includes('\n');
}
export function metric(expected:string[],actual:string[],duplicatesAreErrors=false){
 const want=new Set(expected),got=new Set(actual),tp=[...got].filter(k=>want.has(k)).length,duplicates=actual.length-got.size;
 const fp=[...got].filter(k=>!want.has(k)).length+(duplicatesAreErrors?duplicates:0),fn=want.size-tp;
 return{tp,fp,fn,expected:want.size,predicted:got.size,duplicates,precision:tp+fp?tp/(tp+fp):null,recall:want.size?tp/want.size:null,missing:[...want].filter(k=>!got.has(k)),extra:[...got].filter(k=>!want.has(k))};
}
export function evaluate(gold:Gold,project:Project,o:Observation){
 assert.equal(o.projectId,gold.projectId);assert.equal(project.id,gold.projectId);assert.equal(canonical(o.scope),canonical(o.projection.semantic.scope));assert.equal(digest(o.projection.semantic),o.projection.digest,'Projection digest');
 const s=o.projection.semantic;for(const c of s.claims)checkClaim(c);for(const e of s.evidence)checkEvidence(e);
 const files=new Map(project.files.map(f=>[f.path,f])),chunks=new Map(o.chunks.map(c=>[c.id,c])),nodes=new Map(o.nodes.map(n=>[n.id,n]));
 for(const f of project.files){assert.equal(o.sources[f.path]?.sha256,f.sha256);assert.equal(sha256(o.sources[f.path]!.text),f.sha256);}
 const eligible=(c:CodeChunk)=>files.has(c.path)&&ENTITY_KINDS.includes(c.kind as typeof ENTITY_KINDS[number]);
 const cref=(c:CodeChunk)=>entityRef(c.path,lexicalName(c,files.get(c.path)!),c.definitionStartLine);
 const ref=(id:string)=>{const c=chunks.get(id);return c&&eligible(c)?cref(c):null;};
 const candidates=o.chunks.filter(eligible),entities=metric(gold.entities.map(e=>tuple(e.id,e.kind,e.endLine)),candidates.map(c=>tuple(cref(c),c.kind,c.endLine)),true);
 const entitiesByKind=Object.fromEntries(ENTITY_KINDS.map(kind=>[kind,metric(gold.entities.filter(e=>e.kind===kind).map(e=>tuple(e.id,e.kind,e.endLine)),candidates.filter(c=>c.kind===kind).map(c=>tuple(cref(c),c.kind,c.endLine)),true)]));
 const entityRangeMismatches=candidates.flatMap(c=>{const g=gold.entities.find(e=>e.id===cref(c));return g&&(g.endLine!==c.endLine||g.evidenceStartLine!==c.startLine)?[{id:g.id,expected:{startLine:g.evidenceStartLine,endLine:g.endLine},actual:{startLine:c.startLine,endLine:c.endLine}}]:[];});
 const syntaxActual=candidates.filter(c=>['function','method'].includes(c.kind)).flatMap(c=>c.syntax.calls.map(call=>tuple(cref(c),call.callee)));
 const syntaxCalls=metric(gold.calls.map(c=>tuple(c.caller,c.expression)),syntaxActual);
 const calls=o.edges.filter(e=>e.relation==='CALLS'&&ref(e.source)).flatMap(e=>{
  const expressions=Array.isArray(e.metadata.expressions)?e.metadata.expressions:typeof e.metadata.expression==='string'?[e.metadata.expression]:[];
  return expressions.filter((x):x is string=>typeof x==='string').map(expression=>({caller:ref(e.source)!,expression,target:ref(e.target),rawTarget:e.target,confidence:e.confidence,resolution:e.metadata.resolution??null}));
 });
 const callRelations=metric(gold.calls.filter(c=>c.target!==null).map(c=>tuple(c.caller,c.expression,c.target)),calls.filter(c=>c.target!==null).map(c=>tuple(c.caller,c.expression,c.target)));
 const expectedKnown=gold.calls.filter(c=>c.target!==null);let attempted=0,correct=0,wrong=0,correctUnknown=0,unsafeGuess=0,missingUnknown=0;
 for(const g of gold.calls){const found=calls.filter(c=>c.caller===g.caller&&c.expression===g.expression),targets=new Set(found.flatMap(c=>c.target?[c.target]:[]));
  if(g.target){if(targets.size){attempted++;if(targets.size===1&&targets.has(g.target))correct++;else wrong++;}}
  else if(targets.size)unsafeGuess++;else if(found.length)correctUnknown++;else missingUnknown++;
 }
 const resolution={eligible:expectedKnown.length,attempted,correct,wrong,abstained:expectedKnown.length-attempted,accuracy:attempted?correct/attempted:null,coverage:expectedKnown.length?attempted/expectedKnown.length:null,recall:expectedKnown.length?correct/expectedKnown.length:null,unknownCases:gold.calls.length-expectedKnown.length,correctUnknown,unsafeGuess,missingUnknown};
 const imports=o.edges.filter(e=>e.relation==='IMPORTS'&&files.has(e.path)).map(e=>tuple(e.path,e.metadata.module??'',nodes.get(e.target)?.path??null));
 const importRelations=metric(gold.imports.map(i=>tuple(i.path,i.module,i.targetPath)),imports);
 const bases=o.edges.filter(e=>e.relation==='INHERITS'&&ref(e.source)).map(e=>tuple(ref(e.source),e.metadata.expression??'',ref(e.target)));
 const inheritance=metric(gold.inheritance.map(i=>tuple(i.source,i.expression,i.target)),bases);
 const goldEntities=new Map(gold.entities.map(e=>[e.id,e])),refs=new Map(s.evidence.map(e=>[e.id,e]));
 const claimRows:{id:string;predicate:string;unit:string;bindingValid:boolean;derivationSupported:boolean;semantic:'SUPPORTED'|'UNSUPPORTED'|'UNKNOWN';authorityViolation:boolean;reason:string}[]=[];
 let outOfScopeClaims=0;
 for(const c of s.claims){
  const evidence=c.evidenceIds.map(id=>{const e=refs.get(id);assert.ok(e,'Missing evidence');return e;}),span=evidence.find(e=>e.type==='SOURCE_SPAN'),staticRef=evidence.find(e=>e.type==='STATIC_RELATION');
  const subject=c.subject.nativeId?chunks.get(c.subject.nativeId):undefined,source=span?.type==='SOURCE_SPAN'?o.sources[span.path]:undefined;
  const spanChunk=span?.type==='SOURCE_SPAN'?chunks.get(span.chunkId):undefined;
  const bindingValid=Boolean(span?.type==='SOURCE_SPAN'&&source&&source.sha256===span.sha256&&spanChunk&&c.subject.nativeId===span.chunkId&&spanChunk.fileHash===span.sha256&&spanChunk.chunkHash===span.chunkHash&&sha256(spanChunk.text)===spanChunk.chunkHash&&matchesSourceSpan(source.text,spanChunk)&&spanChunk.startLine===span.startLine&&spanChunk.endLine===span.endLine&&spanChunk.parserVersion===span.parserVersion&&spanChunk.algorithmVersion===span.algorithmVersion);
  let unit='',derivationSupported=false,semantic:'SUPPORTED'|'UNSUPPORTED'|'UNKNOWN'='UNSUPPORTED',reason='';
  if(['DECLARES_FUNCTION','DECLARES_TYPE'].includes(c.predicate)&&subject&&eligible(subject)){
   const id=cref(subject),g=goldEntities.get(id),name=files.has(subject.path)&&typeof c.literal==='string'&&c.literal.startsWith(files.get(subject.path)!.modulePrefix+'.')?c.literal.slice(files.get(subject.path)!.modulePrefix.length+1):c.literal;
   unit=tuple(c.predicate,id);derivationSupported=c.literal===subject.qualifiedName;
   const kindMatches=Boolean(g&&(c.predicate==='DECLARES_FUNCTION'?['function','method'].includes(g.kind):['class','interface'].includes(g.kind)));
   semantic=kindMatches&&g!.name===name&&span?.type==='SOURCE_SPAN'&&span.startLine===g!.evidenceStartLine&&span.endLine===g!.endLine?'SUPPORTED':'UNSUPPORTED';reason=semantic==='SUPPORTED'?'source declaration, not implementation correctness':'gold declaration/range mismatch';
  }else if(c.predicate==='CONTAINS_CALL'&&subject&&eligible(subject)){
   unit=tuple(c.predicate,cref(subject),c.literal);derivationSupported=subject.syntax.calls.some(call=>call.callee===c.literal);semantic=gold.calls.some(g=>g.caller===cref(subject)&&g.expression===c.literal)?'SUPPORTED':'UNSUPPORTED';reason='unique caller/expression syntax, not target correctness';
  }else if(c.predicate==='STATICALLY_REFERENCES'&&staticRef?.type==='STATIC_RELATION'&&['CALLS','IMPORTS','INHERITS'].includes(staticRef.relation)){
   const parent=o.edges.find(e=>e.source===staticRef.source&&e.target===staticRef.target&&e.relation===staticRef.relation);
   derivationSupported=Boolean(parent&&staticRef.sourceSnapshot===s.sourceSnapshot&&parent.confidence===staticRef.resolution&&c.subject.nativeId===staticRef.source&&(c.object?.nativeId??null)===(chunks.has(staticRef.target)?staticRef.target:null)&&c.literal===staticRef.relation+':'+staticRef.target);
   const sourceRef=ref(staticRef.source),targetRef=ref(staticRef.target);unit=tuple(c.predicate,staticRef.relation,sourceRef??subject?.path??spanChunk?.path,targetRef??nodes.get(staticRef.target)?.path??null);
   if(staticRef.relation==='CALLS'){
    const expressions=parent?(Array.isArray(parent.metadata.expressions)?parent.metadata.expressions:typeof parent.metadata.expression==='string'?[parent.metadata.expression]:[]):[];
    const gs=gold.calls.filter(g=>g.caller===sourceRef&&expressions.includes(g.expression));
    if(!parent)semantic='UNSUPPORTED';else if(!gs.length)semantic='UNSUPPORTED';else if(targetRef===null)semantic='UNKNOWN';else semantic=gs.every(g=>g.target===targetRef)?'SUPPORTED':'UNSUPPORTED';reason='gold static target; shared derivation is not independent confirmation';
   }else if(staticRef.relation==='IMPORTS'){
    const sourcePath=chunks.get(staticRef.source)?.path,targetPath=nodes.get(staticRef.target)?.path??null;
    unit=tuple(c.predicate,'IMPORTS',sourcePath,parent?.metadata.module??'',targetPath);
    semantic=gold.imports.some(g=>g.path===sourcePath&&g.module===parent?.metadata.module&&g.targetPath===targetPath)?'SUPPORTED':'UNSUPPORTED';reason='file/module import relation';
   }else{unit=tuple(c.predicate,'INHERITS',sourceRef,parent?.metadata.expression??'',targetRef);semantic=gold.inheritance.some(g=>g.source===sourceRef&&g.expression===parent?.metadata.expression&&g.target===targetRef)?'SUPPORTED':'UNSUPPORTED';reason='source-level base declaration';}
  }else{outOfScopeClaims++;continue;}
  const authorityViolation=c.predicate==='STATICALLY_REFERENCES'&&(c.extraction!=='STATIC_INFERENCE'||c.observation!=='INFERRED');
  claimRows.push({id:c.id,predicate:c.predicate,unit,bindingValid,derivationSupported,semantic,authorityViolation,reason});
 }
 const expectedClaimUnits=[...gold.entities.map(e=>tuple(['class','interface'].includes(e.kind)?'DECLARES_TYPE':'DECLARES_FUNCTION',e.id)),...gold.calls.map(c=>tuple('CONTAINS_CALL',c.caller,c.expression))];
 const deliveredClaimUnits=claimRows.filter(c=>c.bindingValid&&c.derivationSupported&&c.semantic==='SUPPORTED'&&!c.authorityViolation).map(c=>c.unit);
 const staticUnits=[...gold.calls.filter(c=>c.target!==null).map(c=>tuple('STATICALLY_REFERENCES','CALLS',c.caller,c.target)),...gold.imports.map(i=>tuple('STATICALLY_REFERENCES','IMPORTS',i.path,i.module,i.targetPath)),...gold.inheritance.map(i=>tuple('STATICALLY_REFERENCES','INHERITS',i.source,i.expression,i.target))];
 return{projectId:gold.projectId,language:gold.language,entities,entitiesByKind,entityRangeMismatches,syntaxCalls,callRelations,importRelations,inheritance,resolution,
  claims:{scored:claimRows.length,outOfScope:outOfScopeClaims,validBinding:claimRows.filter(c=>c.bindingValid).length,supportedDerivation:claimRows.filter(c=>c.derivationSupported).length,semanticSupported:claimRows.filter(c=>c.semantic==='SUPPORTED').length,semanticUnknown:claimRows.filter(c=>c.semantic==='UNKNOWN').length,semanticUnsupported:claimRows.filter(c=>c.semantic==='UNSUPPORTED').length,authorityViolations:claimRows.filter(c=>c.authorityViolation).length,bindingOnlyWouldAcceptWrong:claimRows.filter(c=>c.bindingValid&&c.semantic==='UNSUPPORTED').length,declarationAndSyntaxCoverage:metric(expectedClaimUnits,deliveredClaimUnits.filter(k=>expectedClaimUnits.includes(k))),staticKnownCoverage:metric(staticUnits,deliveredClaimUnits.filter(k=>staticUnits.includes(k))),byPredicate:['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL','STATICALLY_REFERENCES'].map(predicate=>{const rows=claimRows.filter(c=>c.predicate===predicate);return{predicate,scored:rows.length,supported:rows.filter(c=>c.bindingValid&&c.derivationSupported&&c.semantic==='SUPPORTED'&&!c.authorityViolation).length,unknown:rows.filter(c=>c.semantic==='UNKNOWN').length,unsupported:rows.filter(c=>!c.bindingValid||!c.derivationSupported||c.semantic==='UNSUPPORTED'||c.authorityViolation).length};}),rows:claimRows},
  producer:o.producer,extractorVersions:{parsers:[...new Set(o.chunks.map(c=>c.parserVersion))].sort(),algorithms:[...new Set(o.chunks.map(c=>c.algorithmVersion))].sort()},occurrenceDiagnostics:{goldOccurrences:gold.calls.reduce((n,c)=>n+c.occurrences,0),nativeSyntaxOccurrences:syntaxActual.length,callsiteLocalization:'UNSUPPORTED'},
 };
}
