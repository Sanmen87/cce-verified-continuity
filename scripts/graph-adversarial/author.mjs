// Hand-authored source and semantic labels. No Native, parser, graph or evaluator imports.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root='evaluation/graph-adversarial',hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const cases=[];
function stage(id,language,stageId,source,labels,transition=null){
 const files=Object.fromEntries(Object.entries(source).map(([p,t])=>[p,t.trim()+'\n']));
 const entities=[],calls=[];
 const E=(file,name,kind,start,end=start,after='')=>{
  const lines=files[file].split('\n'),from=after?lines.indexOf(after):0;assert.ok(from>=0,after);
  const a=lines.indexOf(start,from),b=lines.indexOf(end,a);assert.ok(a>=0&&b>=a,`${file}:${name}`);
  const ref=`${file}::${name}@${a+1}`;entities.push({id:ref,path:file,name,kind,definitionLine:a+1,endLine:b+1,evidenceStartLine:a+1,role:'implementation'});return ref;
 };
 const C=(caller,expression,target,category,rationale)=>calls.push({id:caller+'::'+expression,caller,expression,occurrences:1,target,basis:target===null?'unknown':'unique-static',rationale,category});
 labels(E,C);
 return{stageId,files,gold:{schemaVersion:2,projectId:id,stageId,split:'heldout',language,entities,calls,imports:[],inheritance:[]},transition};
}
function add(id,language,categories,states){cases.push({id,language,categories,states});}

add('py-shadow','python',['shadowing','dynamic-calls'],[stage('py-shadow','python','s0',{'scopes.py':`
def route():
    return 10

def outer():
    def route():
        return 20
    return route()

def parameter(route):
    return route()

def recurse(recurse):
    return recurse()

def recursion(n):
    if n == 0:
        return 1
    return recursion(n - 1)

def rebind(callback):
    route = callback
    return route()

def ordinary():
    return route()
`},(E,C)=>{
 const f='scopes.py',route=E(f,'route','function','def route():','    return 10'),outer=E(f,'outer','function','def outer():','    return route()'),nested=E(f,'outer.route','function','    def route():','        return 20'),p=E(f,'parameter','function','def parameter(route):','    return route()'),r=E(f,'recurse','function','def recurse(recurse):','    return recurse()'),rec=E(f,'recursion','function','def recursion(n):','    return recursion(n - 1)'),rebind=E(f,'rebind','function','def rebind(callback):','    return route()'),ordinary=E(f,'ordinary','function','def ordinary():','    return route()');
 C(outer,'route',nested,'shadowing','Nearest enclosing function binding.');C(p,'route',null,'shadowing','Parameter shadows the module function.');C(r,'recurse',null,'shadowing','Same-named parameter shadows the function name inside its body.');C(rec,'recursion',rec,'shadowing','Unshadowed recursive reference to this function.');C(rebind,'route',null,'dynamic-calls','Local assignment from unknown callback shadows module binding.');C(ordinary,'route',route,'shadowing','Unshadowed module declaration.');
})]);
add('ts-shadow','typescript',['shadowing','dynamic-calls'],[stage('ts-shadow','typescript','s0',{'scopes.ts':`
export function route() { return 10; }
export function outer() {
  function route() { return 20; }
  return route();
}
export function parameter(route: () => number) {
  return route();
}
export function recurse(recurse: () => number) {
  return recurse();
}
export function recursion(n: number): number {
  return n === 0 ? 1 : recursion(n - 1);
}
export function rebind(callback: () => number) {
  const route = callback;
  return route();
}
export function ordinary() { return route(); }
`},(E,C)=>{
 const f='scopes.ts',route=E(f,'route','function','export function route() { return 10; }'),outer=E(f,'outer','function','export function outer() {','}'),nested=E(f,'outer.route','function','  function route() { return 20; }'),p=E(f,'parameter','function','export function parameter(route: () => number) {','}'),r=E(f,'recurse','function','export function recurse(recurse: () => number) {','}'),rec=E(f,'recursion','function','export function recursion(n: number): number {','}'),b=E(f,'rebind','function','export function rebind(callback: () => number) {','}'),ordinary=E(f,'ordinary','function','export function ordinary() { return route(); }');
 C(outer,'route',nested,'shadowing','Nearest nested function binding.');C(p,'route',null,'shadowing','Parameter shadows module function.');C(r,'recurse',null,'shadowing','A parameter with the function name is a callable parameter, not self recursion.');C(rec,'recursion',rec,'shadowing','Unshadowed recursive declaration.');C(b,'route',null,'dynamic-calls','Local binding initialized by unknown callback.');C(ordinary,'route',route,'shadowing','Unshadowed module function.');
})]);
add('py-imports','python',['imports-exports','dynamic-calls'],[stage('py-imports','python','s0',{
 'ops.py':`def normalize():\n    return 1\n\ndef adjust():\n    return normalize()`,
 'bridge.py':`from ops import normalize as exposed`,
 'decoy.py':`def normalize():\n    return 999`,
 'app.py':`from bridge import exposed as clean\nimport ops as mod\n\ndef run():\n    return clean() + mod.normalize()\n\ndef receiver(mod):\n    return mod.normalize()\n\ndef callback(clean):\n    return clean()`
},(E,C)=>{
 const n=E('ops.py','normalize','function','def normalize():','    return 1'),a=E('ops.py','adjust','function','def adjust():','    return normalize()');E('decoy.py','normalize','function','def normalize():','    return 999');const r=E('app.py','run','function','def run():','    return clean() + mod.normalize()'),d=E('app.py','receiver','function','def receiver(mod):','    return mod.normalize()'),b=E('app.py','callback','function','def callback(clean):','    return clean()');
 C(a,'normalize',n,'imports-exports','Local module definition.');C(r,'clean',n,'imports-exports','Explicit imported re-export alias, then caller alias.');C(r,'mod.normalize',n,'imports-exports','Namespace import binding to ops.');C(d,'mod.normalize',null,'dynamic-calls','Receiver parameter shadows namespace import.');C(b,'clean',null,'dynamic-calls','Callback parameter shadows imported alias.');
})]);
add('ts-exports','typescript',['imports-exports','dynamic-calls'],[stage('ts-exports','typescript','s0',{
 'left.ts':`export default function normalize() { return 1; }\nexport function named() { return 2; }`,
 'right.ts':`export function named() { return 999; }`,
 'barrel.ts':`export { default as chosen, named } from './left.js';`,
 'conflict.ts':`export * from './left.js';\nexport * from './right.js';`,
 'main.ts':`import defaultFn from './left.js';\nimport * as ns from './barrel.js';\nimport { chosen as alias } from './barrel.js';\n\nexport function run() {\n  return defaultFn() + ns.chosen() + alias() + ns.named();\n}\nexport function dynamic(ns: { chosen: () => number }) {\n  return ns.chosen();\n}`,
 'ambiguous.ts':`import { named } from './conflict.js';\nexport function conflict() { return named(); }`
},(E,C)=>{
 const n=E('left.ts','normalize','function','export default function normalize() { return 1; }'),named=E('left.ts','named','function','export function named() { return 2; }');E('right.ts','named','function','export function named() { return 999; }');const run=E('main.ts','run','function','export function run() {','}'),d=E('main.ts','dynamic','function','export function dynamic(ns: { chosen: () => number }) {','}'),a=E('ambiguous.ts','conflict','function','export function conflict() { return named(); }');
 C(run,'defaultFn',n,'imports-exports','Default import of a named default function.');C(run,'ns.chosen',n,'imports-exports','Namespace member follows explicit default re-export.');C(run,'alias',n,'imports-exports','Named re-export with caller alias.');C(run,'ns.named',named,'imports-exports','Namespace member follows named re-export.');C(d,'ns.chosen',null,'dynamic-calls','Unknown receiver shadows namespace import.');C(a,'named',null,'imports-exports','Conflicting star exports are not a uniquely valid binding; source is intentionally semantically ambiguous.');
})]);
add('py-methods','python',['methods','dynamic-calls','shadowing'],[stage('py-methods','python','s0',{'objects.py':`
def execute():
    return 100

class Base:
    def execute(self):
        return 1
    def helper(self):
        return self.execute()

class Child(Base):
    def execute(self):
        return 2
    def run(self):
        return self.execute() + self.helper()

class Other:
    def execute(self):
        return 3
    def bare(self):
        return execute()
    def rebound(self, callback):
        self = callback
        return self.execute()

def dynamic(receiver):
    return receiver.execute()
`},(E,C)=>{
 const f='objects.py',global=E(f,'execute','function','def execute():','    return 100');E(f,'Base','class','class Base:','        return self.execute()');const base=E(f,'Base.execute','method','    def execute(self):','        return 1','class Base:'),helper=E(f,'Base.helper','method','    def helper(self):','        return self.execute()');E(f,'Child','class','class Child(Base):','        return self.execute() + self.helper()');const child=E(f,'Child.execute','method','    def execute(self):','        return 2','class Child(Base):'),run=E(f,'Child.run','method','    def run(self):','        return self.execute() + self.helper()');E(f,'Other','class','class Other:','        return self.execute()');E(f,'Other.execute','method','    def execute(self):','        return 3','class Other:');const bare=E(f,'Other.bare','method','    def bare(self):','        return execute()'),rebound=E(f,'Other.rebound','method','    def rebound(self, callback):','        return self.execute()'),d=E(f,'dynamic','function','def dynamic(receiver):','    return receiver.execute()');
 C(helper,'self.execute',base,'methods','Lexical source-level Base member lookup, not universal runtime target.');C(run,'self.execute',child,'methods','Lexical Child override under source-level member contract.');C(run,'self.helper',helper,'methods','Inherited lookup through explicit single base.');C(bare,'execute',global,'shadowing','A Python class namespace is not the lexical closure of a method.');C(rebound,'self.execute',null,'dynamic-calls','Reassignment of self removes a justified lexical receiver binding.');C(d,'receiver.execute',null,'dynamic-calls','Unknown dynamic receiver despite same-name methods.');
})]);
add('ts-methods','typescript',['methods','dynamic-calls'],[stage('ts-methods','typescript','s0',{'objects.ts':`
export class Base {
  execute() { return 1; }
  helper() { return this.execute(); }
}
export class Child extends Base {
  execute() { return 2; }
  run() { return this.execute() + this.helper() + super.execute(); }
}
export class Other {
  execute() { return 3; }
}
export function dynamic(receiver: { execute: () => number }) { return receiver.execute(); }
export function callback(run: () => number) { return run(); }
`},(E,C)=>{
 const f='objects.ts';E(f,'Base','class','export class Base {','}');const base=E(f,'Base.execute','method','  execute() { return 1; }'),helper=E(f,'Base.helper','method','  helper() { return this.execute(); }');E(f,'Child','class','export class Child extends Base {','}');const child=E(f,'Child.execute','method','  execute() { return 2; }'),run=E(f,'Child.run','method','  run() { return this.execute() + this.helper() + super.execute(); }');E(f,'Other','class','export class Other {','}');E(f,'Other.execute','method','  execute() { return 3; }');const d=E(f,'dynamic','function','export function dynamic(receiver: { execute: () => number }) { return receiver.execute(); }'),cb=E(f,'callback','function','export function callback(run: () => number) { return run(); }');
 C(helper,'this.execute',base,'methods','Source-level lexical Base member; runtime overriding not asserted.');C(run,'this.execute',child,'methods','Source-level Child override.');C(run,'this.helper',helper,'methods','Explicit single-base inherited member.');C(run,'super.execute',base,'methods','Explicit super lookup selects the base method at source level.');C(d,'receiver.execute',null,'dynamic-calls','Structural callable property has no uniquely identified implementation declaration.');C(cb,'run',null,'dynamic-calls','Unknown callable parameter.');
})]);

const pyStages=[
 {id:'s0',files:{'service.py':'def work():\n    return 1','caller.py':'from service import work\n\ndef run():\n    return work()'},target:['service.py','work','def work():','    return 1'],transition:null},
 {id:'s1',files:{'service.py':'def renamed():\n    return 1','caller.py':'from service import work\n\ndef run():\n    return work()'},target:null,transition:{kind:'rename',unchanged:['caller.py'],absent:[]}},
 {id:'s2',files:{'moved.py':'def renamed():\n    return 1','caller.py':'from moved import renamed as work\n\ndef run():\n    return work()'},target:['moved.py','renamed','def renamed():','    return 1'],transition:{kind:'move',unchanged:[],absent:['service.py']}},
 {id:'s3',files:{'caller.py':'from moved import renamed as work\n\ndef run():\n    return work()'},target:null,transition:{kind:'delete',unchanged:['caller.py'],absent:['moved.py']}},
 {id:'s4',files:{'moved.py':'def renamed():\n    return 99','caller.py':'from moved import renamed as work\n\ndef run():\n    return work()'},target:['moved.py','renamed','def renamed():','    return 99'],transition:{kind:'recreate',unchanged:['caller.py'],absent:[]}}
];
add('py-evolution','python',['identity','freshness'],pyStages.map(s=>stage('py-evolution','python',s.id,s.files,(E,C)=>{
 let target=null;if(s.target){const [p,name,start,end]=s.target;target=E(p,name,'function',start,end);}else if(s.files['service.py'])E('service.py','renamed','function','def renamed():','    return 1');
 const run=E('caller.py','run','function','def run():','    return work()');C(run,'work',target,'identity',target?'Current explicit import in this state.':'Imported symbol/module is absent; an old target is not current evidence.');
},s.transition)));
const core='export function left() { return 1; }\nexport function right() { return 2; }',caller="import { active as go } from './relay.js';\nexport function run() { return go(); }";
add('ts-dependency','typescript',['freshness','imports-exports'],['s0','s1','s2'].map((id,i)=>stage('ts-dependency','typescript',id,{'core.ts':i===2?core.replace('return 2','return 22'):core,'relay.ts':`export { ${i===0?'left':'right'} as active } from './core.js';`,'caller.ts':caller},(E,C)=>{
 const left=E('core.ts','left','function','export function left() { return 1; }'),right=E('core.ts','right','function',`export function right() { return ${i===2?22:2}; }`),run=E('caller.ts','run','function','export function run() { return go(); }');C(run,'go',i===0?left:right,'freshness','Binding follows current dependency export, even when caller SHA stays unchanged.');
},i?{kind:'dependency-change',unchanged:i===1?['caller.ts','core.ts']:['caller.ts','relay.ts'],absent:[]}:null)));

const manifest={schemaVersion:2,split:'heldout',date:'2026-11-28',origin:'authored',license:'Apache-2.0',authorId:'codex-root',status:'PREPARED_UNREVIEWED',reviewPath:'review.json',thresholds:{resolvedPrecision:1,eligibleRecall:0.8,claimSupportPrecision:1,unsafeGuesses:0,authorityViolations:0,minEligible:20,minUnknown:12},cases:[]};
await fs.mkdir(root,{recursive:true});
for(const c of cases){const stages=[];for(const s of c.states){const dir=`${c.id}/${s.stageId}`;await fs.mkdir(root+'/'+dir+'/source',{recursive:true});const files=[];for(const [p,text]of Object.entries(s.files)){const artifact=dir+'/source/'+p;await fs.writeFile(root+'/'+artifact,text,{flag:'wx'});files.push({path:p,modulePrefix:p.replace(/\.[^.]+$/,'').replaceAll('/','.'),sha256:hash(text),artifact});}const goldPath=dir+'/gold.json',goldText=JSON.stringify(s.gold,null,2)+'\n';await fs.writeFile(root+'/'+goldPath,goldText,{flag:'wx'});stages.push({id:s.stageId,files,goldPath,goldSha256:hash(goldText),transition:s.transition});}manifest.cases.push({id:c.id,language:c.language,categories:c.categories,stages});}
const manifestText=JSON.stringify(manifest,null,2)+'\n';await fs.writeFile(root+'/manifest.json',manifestText,{flag:'wx'});
await fs.writeFile(root+'/review.json',JSON.stringify({schemaVersion:1,corpusDigest:hash(manifestText),status:'PENDING',reviewerId:null,producerOutputsSeen:null,scope:[],findings:[]},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({projects:cases.length,states:cases.flatMap(c=>c.states).length,entities:cases.flatMap(c=>c.states).reduce((n,s)=>n+s.gold.entities.length,0),calls:cases.flatMap(c=>c.states).reduce((n,s)=>n+s.gold.calls.length,0),eligible:cases.flatMap(c=>c.states).reduce((n,s)=>n+s.gold.calls.filter(c=>c.target!==null).length,0)}));
