import type {CodeChunk,LanguageAdapter,ImportFact}from './contracts.ts';
import type {ExportBinding}from './languages/tree-sitter.ts';
export const SCOPED_RESOLUTION_VERSION='scoped-resolver-v5';
export const MAX_INHERITANCE_DEPTH=8;
/** Conservative static binding resolution. A same-name symbol elsewhere is never proof of a binding. */
export function scopedResolver(chunks:readonly CodeChunk[],language:(file:string)=>LanguageAdapter){
 const byId=new Map(chunks.map(c=>[c.id,c])),modules=new Map(chunks.filter(c=>c.kind==='module').map(c=>[c.path,c])),files=new Set(modules.keys());
 const children=new Map<string,CodeChunk[]>();for(const c of chunks)if(c.parentId)children.set(c.parentId,[...children.get(c.parentId)??[],c]);
 const one=(rows:CodeChunk[]):CodeChunk|null=>{
  if(rows.length===1)return rows[0]!;
  const bodies=rows.filter(c=>c.callable?.role==='IMPLEMENTATION');if(bodies.length!==1)return null;
  const body=bodies[0]!;
  // Coalesce only a single implementation and its compatible AST overload signatures.
  return rows.every(c=>c.id===body.id||c.path===body.path&&c.parentId===body.parentId&&c.name===body.name&&c.kind===body.kind&&c.callable?.role==='DECLARATION_ONLY'&&c.callable.overloadSignature&&c.callable.kind===body.callable!.kind&&c.callable.visibility===body.callable!.visibility)?body:null;
 };
 const members=(parent:CodeChunk,name:string)=>children.get(parent.id)?.filter(c=>c.name===name&&!['module','import'].includes(c.kind))??[];
 const exportsOf=(file:string,name:string,seen=new Set<string>()):CodeChunk|null=>{
  const key=JSON.stringify([file,name]);if(seen.has(key)||seen.size>=16)return null;const next=new Set(seen).add(key),module=modules.get(file);if(!module)return null;
  if(module.language==='python'){
   const direct=members(module,name);if(direct.length)return one(direct);
   const imports=(children.get(module.id)??[]).filter(c=>c.kind==='import').flatMap(c=>c.syntax.imports).filter(i=>(i.alias??i.name??i.module.split('.')[0])===name);
   if(imports.length!==1)return null;const i=imports[0]!,target=language(file).resolveImport(file,i.module,files,i.relative);return target&&i.name?exportsOf(target,i.name,next):null;
  }
  const bindings=(module.metadata.exportBindings??[])as ExportBinding[];
  let matches=bindings.filter(b=>b.name===name);
  if(matches.length>1){
   const bodies=matches.filter(b=>!b.overloadSignature),body=bodies.length===1?bodies[0]:null;
   if(!body||body.module||!body.local||matches.some(b=>b.module||b.local!==body.local||b.typeOnly||b.imported!==body.imported))return null;
   matches=[body];
  }
  if(matches.length){const b=matches[0]!;if(b.typeOnly)return null;if(b.module){const target=language(file).resolveImport(file,b.module,files);return target?exportsOf(target,b.imported??name,next):null;}
   const direct=b.local?members(module,b.local):[];if(direct.length)return one(direct);
   const imports=(children.get(module.id)??[]).filter(c=>c.kind==='import').flatMap(c=>c.syntax.imports).filter(i=>(i.alias??i.name)===b.local);
   if(imports.length===1){const i=imports[0]!;if(i.typeOnly)return null;const target=language(file).resolveImport(file,i.module,files,i.relative);return target?exportsOf(target,i.name??name,next):null;}return null;
  }
  const wildcard=bindings.filter(b=>b.name==='*'&&b.module&&!b.typeOnly).flatMap(b=>{const target=language(file).resolveImport(file,b.module!,files);const found=target?exportsOf(target,name,next):null;return found?[found]:[];});
  return one([...new Map(wildcard.map(c=>[c.id,c])).values()]);
 };
 const importTarget=(from:string,i:ImportFact,tail:string[]):CodeChunk|null=>{
  if(i.typeOnly)return null;
  const file=language(from).resolveImport(from,i.module,files,i.relative);if(!file)return null;
  const namespace=i.name===null||i.name==='*';let target=namespace?(tail.length?exportsOf(file,tail.shift()!):modules.get(file)??null):exportsOf(file,i.name!);
  for(const member of tail)target=target?one(members(target,member)):null;
  return target;
 };
 // Shared lexical binding lookup; base expressions start in the enclosing scope,
 // never in the class body or through receiver/inheritance resolution.
 const lexical=(source:CodeChunk,name:string):{chunk:CodeChunk|null;resolution:string}=>{
  const result=(chunk:CodeChunk|null,resolution:string)=>({chunk,resolution});
  if(!/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(name))return result(null,'unresolved');
  const [head,...tail]=name.split('.');
  let scope:CodeChunk|undefined=source;
  while(scope){
   if([...(scope.metadata.parameterNames as string[]??[]),...(scope.metadata.localNames as string[]??[])].includes(head!))return result(null,'unresolved');
   const locals=members(scope,head!);
   if(locals.length){let target=one(locals);for(const part of tail)target=target?one(members(target,part)):null;return result(target,'lexical-symbol');}
   const bound=(children.get(scope.id)??[]).filter(c=>c.kind==='import').flatMap(c=>c.syntax.imports).filter(i=>(i.alias??i.name??i.module.split('.')[0])===head);
   if(bound.length)return result(bound.length===1?importTarget(source.path,bound[0]!,[...tail]):null,'static-import');
   // Recursion is eligible only after this function's local/import/parameter bindings.
   if(scope===source&&!tail.length&&source.name===head&&source.kind==='function')return result(source,'recursive-function');
   const parent:CodeChunk|undefined=scope.parentId?byId.get(scope.parentId):undefined;
   // Class namespace is not a lexical closure for method bare-name references.
   scope=parent&&scope.kind==='method'&&parent.kind==='class'?(parent.parentId?byId.get(parent.parentId):undefined):parent;
  }
  return result(null,'unresolved');
 };
 const chains=new Map<string,CodeChunk[]|null>();
 const chain=(owner:CodeChunk):CodeChunk[]|null=>{
  if(chains.has(owner.id))return chains.get(owner.id)!;
  const rows:CodeChunk[]=[],seen=new Set<string>();let current:CodeChunk|null=owner;
  while(current){
   if(current.kind!=='class'||/\.pyi$/i.test(current.path)||current.syntax.decorators.length||current.language==='python'&&current.signature.includes('=')||seen.has(current.id)){chains.set(owner.id,null);return null;}
   seen.add(current.id);rows.push(current);const bases:string[]=current.syntax.bases;
   if(!bases.length){chains.set(owner.id,rows);return rows;}
   if(bases.length!==1||rows.length>MAX_INHERITANCE_DEPTH){chains.set(owner.id,null);return null;}
   const parent:CodeChunk|undefined=current.parentId?byId.get(current.parentId):undefined;
   current=parent?lexical(parent,bases[0]!).chunk:null;
  }
  chains.set(owner.id,null);return null;
 };
 const ordinaryMethod=(c:CodeChunk)=>{
  if(c.kind!=='method'||c.syntax.decorators.length||c.callable?.kind!=='INSTANCE_METHOD')return false;
  if(c.language==='python')return(c.metadata.parameterNames as string[]??[])[0]==='self';
  return ['typescript','javascript','tsx'].includes(c.language);
 };
 const concreteMethod=(c:CodeChunk)=>{
  return ordinaryMethod(c)&&c.callable?.role==='IMPLEMENTATION';
 };
 const inherited=(owner:CodeChunk,name:string):CodeChunk|null=>{
  // Validate the entire bounded chain before accepting even its nearest match.
  // A missing/dynamic/multiple/cyclic base cannot be hidden behind an early hit.
  const bases=chain(owner);if(!bases)return null;
  for(const base of bases.slice(1)){const hits=members(base,name);if(hits.length){const hit=one(hits);return hit&&concreteMethod(hit)&&hit.callable?.visibility!=='PRIVATE'?hit:null;}}
  return null;
 };
 const receiverOwner=(source:CodeChunk,head:string):CodeChunk|null=>{
  let owner:CodeChunk|undefined=source;while(owner&&!['class','interface'].includes(owner.kind)){
   if((owner.metadata.localNames as string[]??[]).includes(head)||(owner.kind!=='method'&&(owner.metadata.parameterNames as string[]??[]).includes(head)))return null;
   // Validate the binding's method context before even the own-member fast path.
   if(owner.kind==='method'&&(!ordinaryMethod(owner)||(head==='self'?owner.language!=='python':!['typescript','javascript','tsx'].includes(owner.language))))return null;
   if(head==='this'&&owner.kind==='function')return null; // No recorded lexical-this/arrow fact.
   owner=owner.parentId?byId.get(owner.parentId):undefined;
  }return owner??null;
 };
 return(source:CodeChunk,name:string,relation:string):{chunk:CodeChunk|null;resolution:string}=>{
  const permitted=(c:CodeChunk)=>relation==='CALLS'?c.kind==='class'||['function','method'].includes(c.kind)&&c.callable?.role==='IMPLEMENTATION'&&['FUNCTION','INSTANCE_METHOD','STATIC_METHOD','CLASS_METHOD'].includes(c.callable.kind):relation==='INHERITS'?['class','interface','type'].includes(c.kind):!['module','import'].includes(c.kind);
  const result=(chunk:CodeChunk|null,resolution:string)=>chunk&&permitted(chunk)?{chunk,resolution}:{chunk:null,resolution:'unresolved'};
  if(!/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(name))return result(null,'unresolved');const [head,...tail]=name.split('.');
  if(relation==='INHERITS'&&source.kind==='class'){
   const parent=source.parentId?byId.get(source.parentId):undefined,resolved=parent?lexical(parent,name):null;
   return result(resolved?.chunk??null,resolved?.resolution??'unresolved');
  }
  if(head==='super'&&['typescript','javascript','tsx'].includes(source.language)){
   // This first slice handles explicit member calls in a method, not super()
   // constructors or nested functions whose lexical home is not recorded.
   const owner=ordinaryMethod(source)?receiverOwner(source,'this'):null;
   return result(owner&&tail.length===1&&relation==='CALLS'?inherited(owner,tail[0]!):null,'super-member');
  }
  if(head==='self'||head==='this'){
   const owner=receiverOwner(source,head);if(!owner)return result(null,'unresolved');
   if(tail.length===1&&relation==='CALLS'&&owner.kind==='class'){
    const own=members(owner,tail[0]!);if(own.length){const hit=one(own);return result(hit&&concreteMethod(hit)?hit:null,'lexical-member');}
    const receiverMatches=head==='self'?source.language==='python':['typescript','javascript','tsx'].includes(source.language);
    return result(receiverMatches&&ordinaryMethod(source)?inherited(owner,tail[0]!):null,'inherited-member');
   }
   let target:CodeChunk|null=owner;for(const part of tail)target=target?one(members(target,part)):null;return result(target,'lexical-member');
  }
  const resolved=lexical(source,name);return result(resolved.chunk,resolved.resolution);
 };
}
