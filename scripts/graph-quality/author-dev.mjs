// Manual source/labels. No Native, parser, graph or evaluator imports.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const base='evaluation/graph-quality';
const sha=s=>createHash('sha256').update(s).digest('hex');
const ref=(p,n,l)=>`${p}::${n}@${l}`;
const entity=(p,n,k,d,e,s=d,role='implementation')=>({id:ref(p,n,d),path:p,name:n,kind:k,definitionLine:d,endLine:e,evidenceStartLine:s,role});
const call=(caller,expression,target,occurrences=1,rationale='Unique source-level lexical/import binding; not a runtime execution proof')=>({id:caller+'::'+expression,caller,expression,occurrences,target,basis:target?'unique-static':'unknown',rationale});
const projects=[];
projects.push({id:'py-static',language:'python',files:{
 'maths.py':['def normalize(value):','    return value * 2','','def duplicate(value):','    return value'],
 'app.py':['from maths import normalize as clean','','def run(value):','    return clean(value) + clean(value)','','def outer(value):','    def clean(item):','        return item + 1','    return clean(value)','','def shadow(clean):','    return clean(3)'],
},entities:[entity('maths.py','normalize','function',1,2),entity('maths.py','duplicate','function',4,5),entity('app.py','run','function',3,4),entity('app.py','outer','function',6,9),entity('app.py','outer.clean','function',7,8),entity('app.py','shadow','function',11,12)],
 calls:[call(ref('app.py','run',3),'clean',ref('maths.py','normalize',1),2),call(ref('app.py','outer',6),'clean',ref('app.py','outer.clean',7)),call(ref('app.py','shadow',11),'clean',null,1,'Parameter shadows module import; no unique static callable target')],imports:[{path:'app.py',module:'maths',targetPath:'maths.py'}],inheritance:[]});
projects.push({id:'py-dynamic',language:'python',files:{
 'dispatch.py':['def mark(fn):','    return fn','','class Left:','    def execute(self):','        return 1','','class Right:','    def execute(self):','        return 2','','@mark','def dispatch(receiver):','    return receiver.execute()','','def invoke(callback):','    return callback()'],
},entities:[entity('dispatch.py','mark','function',1,2),entity('dispatch.py','Left','class',4,6),entity('dispatch.py','Left.execute','method',5,6),entity('dispatch.py','Right','class',8,10),entity('dispatch.py','Right.execute','method',9,10),entity('dispatch.py','dispatch','function',13,14,12),entity('dispatch.py','invoke','function',16,17)],
 calls:[call(ref('dispatch.py','dispatch',13),'receiver.execute',null,1,'Untyped receiver; same-name methods are decoys, not proven targets'),call(ref('dispatch.py','invoke',16),'callback',null,1,'Callable parameter has no static definition binding')],imports:[],inheritance:[]});
projects.push({id:'ts-static',language:'typescript',files:{
 'lib.ts':['export const scale = (value: number) => value * 2;','','export function adjust(value: number) {','  return scale(value) + 1;','}'],
 'barrel.ts':["export { adjust as calibrate } from './lib.js';"],
 'main.ts':["import { calibrate as tune } from './barrel.js';",'','export function run(value: number) {','  return tune(value);','}'],
},entities:[entity('lib.ts','scale','function',1,1),entity('lib.ts','adjust','function',3,5),entity('main.ts','run','function',3,5)],
 calls:[call(ref('lib.ts','adjust',3),'scale',ref('lib.ts','scale',1)),call(ref('main.ts','run',3),'tune',ref('lib.ts','adjust',3))],imports:[{path:'main.ts',module:'./barrel.js',targetPath:'barrel.ts'},{path:'barrel.ts',module:'./lib.js',targetPath:'lib.ts'}],inheritance:[]});
projects.push({id:'ts-methods',language:'typescript',files:{
 'objects.ts':['export interface Runner {','  execute(): number;','}','','export class Base {','  execute() { return 1; }','}','','export class Child extends Base {','  execute() { return 2; }','  run() { return this.execute(); }','}','','export class Other {','  execute() { return 3; }','}','','export function dispatch(receiver: Runner) {','  return receiver.execute();','}'],
},entities:[entity('objects.ts','Runner','interface',1,3,1,'declaration-only'),entity('objects.ts','Runner.execute','method',2,2,2,'declaration-only'),entity('objects.ts','Base','class',5,7),entity('objects.ts','Base.execute','method',6,6),entity('objects.ts','Child','class',9,12),entity('objects.ts','Child.execute','method',10,10),entity('objects.ts','Child.run','method',11,11),entity('objects.ts','Other','class',14,16),entity('objects.ts','Other.execute','method',15,15),entity('objects.ts','dispatch','function',18,20)],
 calls:[call(ref('objects.ts','Child.run',11),'this.execute',ref('objects.ts','Child.execute',10),1,'Static lexical member of Child; not proof of runtime dispatch for every subclass'),call(ref('objects.ts','dispatch',18),'receiver.execute',null,1,'Interface parameter permits multiple implementations; no unique static member target')],imports:[],inheritance:[{source:ref('objects.ts','Child',9),expression:'Base',target:ref('objects.ts','Base',5)}]});
await fs.mkdir(base,{recursive:true});const manifest={schemaVersion:1,date:'2026-11-28',splitStatus:{dev:'READY',heldout:'NOT_PREPARED'},projects:[]};
for(const p of projects){const directory='dev/'+p.id;await fs.mkdir(path.join(base,directory),{recursive:true});const files=[];
 for(const [name,lines]of Object.entries(p.files)){const text=lines.join('\n')+'\n';await fs.writeFile(path.join(base,directory,name),text,{flag:'wx'});files.push({path:name,sha256:sha(text),modulePrefix:name.replace(/\.[^.]+$/,'').replaceAll('/','.')});}
 const gold={schemaVersion:1,projectId:p.id,split:'dev',language:p.language,annotation:{basis:'manual-from-source',nativeOutputUsed:false,blindReview:false,reviewer:'single-author; independent second review not performed'},entities:p.entities,calls:p.calls,imports:p.imports,inheritance:p.inheritance};
 const serialized=JSON.stringify(gold,null,2)+'\n',goldPath=directory+'/gold.json';await fs.writeFile(path.join(base,goldPath),serialized,{flag:'wx'});
 manifest.projects.push({id:p.id,language:p.language,split:'dev',license:'Apache-2.0',origin:'authored',upstreamCommit:null,directory,files,goldPath,goldSha256:sha(serialized)});
}
await fs.writeFile(base+'/manifest.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({projects:projects.length,files:manifest.projects.reduce((n,p)=>n+p.files.length,0),entities:projects.reduce((n,p)=>n+p.entities.length,0),uniqueCalls:projects.reduce((n,p)=>n+p.calls.length,0)}));
