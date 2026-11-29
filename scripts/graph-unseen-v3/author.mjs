// New source/gold authored after v3 was fixed, before any producer observation.
// No parser, Native, graph, evaluator or historical fixture imports.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root='evaluation/graph-unseen-v3',hash=b=>crypto.createHash('sha256').update(b).digest('hex'),cases=[];
function stage(id,language,stageId,source,labels,transition=null){
 const files=Object.fromEntries(Object.entries(source).map(([p,t])=>[p,t.trim()+'\n'])),entities=[],calls=[];
 const E=(p,name,kind,start,end=start,after='',role='implementation',span=null)=>{
  const lines=files[p].split('\n'),from=after?lines.indexOf(after):0,a=lines.indexOf(start,from),b=lines.indexOf(end,a);assert.ok(from>=0&&a>=0&&b>=a,`${p}:${name}`);
  const ref=`${p}::${name}@${a+1}`,evidenceStartLine=span?lines.lastIndexOf(span,a)+1:a+1;assert.ok(evidenceStartLine>0&&evidenceStartLine<=a+1);
  entities.push({id:ref,path:p,name,kind,definitionLine:a+1,endLine:b+1,evidenceStartLine,role});return ref;
 };
 const C=(caller,expression,target,category,rationale)=>calls.push({id:caller+'::'+expression,caller,expression,occurrences:1,target,basis:target===null?'unknown':'unique-static',rationale,category});labels(E,C);
 return{stageId,files,gold:{schemaVersion:2,split:'heldout',projectId:id,stageId,language,entities,calls,imports:[],inheritance:[]},transition};
}
const add=(id,language,categories,states)=>cases.push({id,language,categories,states});

add('py-unpack','python',['shadowing','dynamic-calls'],[stage('py-unpack','python','s0',{'tasks.py':`
def ready():
    return 7

def unpack(bundle):
    unpack, label = bundle
    return unpack()

def iterate(actions):
    for iterate in actions:
        return iterate()
    return 0

def ordinary():
    return ready()

def outer():
    def ready():
        return 8
    return ready()

def argument(ready):
    return ready()
`},(E,C)=>{
 const p='tasks.py',ready=E(p,'ready','function','def ready():','    return 7'),u=E(p,'unpack','function','def unpack(bundle):','    return unpack()'),i=E(p,'iterate','function','def iterate(actions):','    return 0'),o=E(p,'ordinary','function','def ordinary():','    return ready()'),outer=E(p,'outer','function','def outer():','    return ready()'),nested=E(p,'outer.ready','function','    def ready():','        return 8'),a=E(p,'argument','function','def argument(ready):','    return ready()');
 C(u,'unpack',null,'shadowing','Tuple assignment binds an unknown callable and shadows the function name.');C(i,'iterate',null,'shadowing','Loop target shadows the function name; element implementation is unknown.');C(o,'ready',ready,'shadowing','Unshadowed module declaration.');C(outer,'ready',nested,'shadowing','Nearest nested function declaration.');C(a,'ready',null,'dynamic-calls','Callable parameter shadows module declaration.');
})]);
add('ts-unpack','typescript',['shadowing','dynamic-calls'],[stage('ts-unpack','typescript','s0',{'tasks.ts':`
export function ready() { return 7; }
export function unpack(bundle: [() => number, string]) {
  const [unpack] = bundle;
  return unpack();
}
export function destructure({ destructure }: { destructure: () => number }) {
  return destructure();
}
export function ordinary() { return ready(); }
export function outer() {
  function ready() { return 8; }
  return ready();
}
export function argument(ready: () => number) { return ready(); }
`},(E,C)=>{
 const p='tasks.ts',ready=E(p,'ready','function','export function ready() { return 7; }'),u=E(p,'unpack','function','export function unpack(bundle: [() => number, string]) {','}'),d=E(p,'destructure','function','export function destructure({ destructure }: { destructure: () => number }) {','}'),o=E(p,'ordinary','function','export function ordinary() { return ready(); }'),outer=E(p,'outer','function','export function outer() {','}'),nested=E(p,'outer.ready','function','  function ready() { return 8; }'),a=E(p,'argument','function','export function argument(ready: () => number) { return ready(); }');
 C(u,'unpack',null,'shadowing','Destructured local callable is not self recursion.');C(d,'destructure',null,'shadowing','Object binding parameter shadows the declared function name.');C(o,'ready',ready,'shadowing','Unshadowed module function.');C(outer,'ready',nested,'shadowing','Nearest nested declaration.');C(a,'ready',null,'dynamic-calls','Unknown callback parameter.');
})]);
add('py-receiver','python',['methods','dynamic-calls'],[stage('py-receiver','python','s0',{'channel.py':`
class Channel:
    def known(self):
        return 1
    def normal(self):
        return self.known() + 1
    @staticmethod
    def external(self):
        return self.known() + 0
    @staticmethod
    def payload(value):
        return value.known()
    def replaced(self, value):
        self = value
        return self.known()

class Child(Channel):
    def relay(self):
        return self.known()
`},(E,C)=>{
 const p='channel.py';E(p,'Channel','class','class Channel:','        return self.known()','class Channel:');
 const channel=E(p,'Channel.known','method','    def known(self):','        return 1'),normal=E(p,'Channel.normal','method','    def normal(self):','        return self.known() + 1'),external=E(p,'Channel.external','method','    def external(self):','        return self.known() + 0','','implementation','    @staticmethod'),payload=E(p,'Channel.payload','method','    def payload(value):','        return value.known()','','implementation','    @staticmethod'),replaced=E(p,'Channel.replaced','method','    def replaced(self, value):','        return self.known()');
 E(p,'Child','class','class Child(Channel):','        return self.known()');const relay=E(p,'Child.relay','method','    def relay(self):','        return self.known()');
 C(normal,'self.known',channel,'methods','Ordinary instance method source-level lookup.');C(external,'self.known',null,'dynamic-calls','Staticmethod self is an arbitrary argument, not an instance binding.');C(payload,'value.known',null,'dynamic-calls','Unknown staticmethod argument.');C(replaced,'self.known',null,'dynamic-calls','Receiver replaced by unknown argument.');C(relay,'self.known',channel,'methods','Single concrete base supplies inherited method.');
})]);
add('ts-modifiers','typescript',['methods','dynamic-calls'],[stage('ts-modifiers','typescript','s0',{'channel.ts':`
export class Channel {
  public known() { return 1; }
  protected baseOnly() { return 2; }
}
export class Child extends Channel {
  known() { return 3; }
  run() { return this.baseOnly() + super.known() + this.known(); }
  public relay() { return this.baseOnly(); }
}
export function external(value: { known: () => number }) { return value.known(); }
`},(E,C)=>{
 const p='channel.ts';E(p,'Channel','class','export class Channel {','}');const known=E(p,'Channel.known','method','  public known() { return 1; }'),base=E(p,'Channel.baseOnly','method','  protected baseOnly() { return 2; }');E(p,'Child','class','export class Child extends Channel {','}');const own=E(p,'Child.known','method','  known() { return 3; }'),run=E(p,'Child.run','method','  run() { return this.baseOnly() + super.known() + this.known(); }'),relay=E(p,'Child.relay','method','  public relay() { return this.baseOnly(); }'),external=E(p,'external','function','export function external(value: { known: () => number }) { return value.known(); }');
 C(run,'this.baseOnly',base,'methods','Protected is accessible inside subclass; body identifies the unique inherited implementation.');C(run,'super.known',known,'methods','Explicit super selects parent body despite child override; public does not create ambiguity.');C(run,'this.known',own,'methods','Child override wins.');C(relay,'this.baseOnly',base,'methods','Public caller modifier does not change inherited declaration binding.');C(external,'value.known',null,'dynamic-calls','Structural receiver has no unique implementation.');
})]);
add('py-route','python',['imports-exports','dynamic-calls'],[stage('py-route','python','s0',{
 'impl.py':'class Worker:\n    def calculate(self):\n        return 4\n\ndef cleanup():\n    return 5',
 'bridge.py':'from impl import Worker as Service\nfrom impl import cleanup as finish',
 'entry.py':'import bridge as api\nfrom bridge import finish as done\n\nclass Job(api.Service):\n    def run(self):\n        return self.calculate()\n\ndef finish():\n    return done()\n\ndef callback(done):\n    return done()'
},(E,C)=>{
 E('impl.py','Worker','class','class Worker:','        return 4');const calculate=E('impl.py','Worker.calculate','method','    def calculate(self):','        return 4'),cleanup=E('impl.py','cleanup','function','def cleanup():','    return 5');E('entry.py','Job','class','class Job(api.Service):','        return self.calculate()');const run=E('entry.py','Job.run','method','    def run(self):','        return self.calculate()'),finish=E('entry.py','finish','function','def finish():','    return done()'),callback=E('entry.py','callback','function','def callback(done):','    return done()');
 C(run,'self.calculate',calculate,'imports-exports','Namespace alias follows Python re-export to concrete source base.');C(finish,'done',cleanup,'imports-exports','Two explicit aliases identify the same source function.');C(callback,'done',null,'dynamic-calls','Parameter shadows imported alias.');
})]);
add('ts-route','typescript',['imports-exports','methods'],[stage('ts-route','typescript','s0',{
 'impl.ts':'export default class Worker {\n  calculate() { return 4; }\n}\nexport function cleanup() { return 5; }',
 'bridge.ts':"export { default as Service, cleanup as finish } from './impl.js';",
 'entry.ts':"import * as api from './bridge.js';\nimport { finish as done } from './bridge.js';\nexport class Job extends api.Service {\n  run() { return this.calculate(); }\n}\nexport function finish() { return done(); }"
},(E,C)=>{
 E('impl.ts','Worker','class','export default class Worker {','}');const calculate=E('impl.ts','Worker.calculate','method','  calculate() { return 4; }'),cleanup=E('impl.ts','cleanup','function','export function cleanup() { return 5; }');E('entry.ts','Job','class','export class Job extends api.Service {','}');const run=E('entry.ts','Job.run','method','  run() { return this.calculate(); }'),finish=E('entry.ts','finish','function','export function finish() { return done(); }');C(run,'this.calculate',calculate,'methods','Namespace and default re-export lead to a unique concrete base.');C(finish,'done',cleanup,'imports-exports','Explicit imported/re-exported function aliases.');
})]);
add('py-descriptor','python',['methods','dynamic-calls'],[stage('py-descriptor','python','s0',{'mailbox.py':`
class Mailbox:
    @property
    def handler(self):
        return self._callback
    def direct(self):
        return self.handler()
    def normal(self):
        return 6
    def plain(self):
        return self.normal()

class Child(Mailbox):
    def relay(self):
        return self.handler()

def invoke(callback):
    return callback()
`},(E,C)=>{
 const p='mailbox.py';E(p,'Mailbox','class','class Mailbox:','        return self.normal()');E(p,'Mailbox.handler','method','    def handler(self):','        return self._callback','','implementation','    @property');const direct=E(p,'Mailbox.direct','method','    def direct(self):','        return self.handler()'),normal=E(p,'Mailbox.normal','method','    def normal(self):','        return 6'),plain=E(p,'Mailbox.plain','method','    def plain(self):','        return self.normal()');E(p,'Child','class','class Child(Mailbox):','        return self.handler()');const relay=E(p,'Child.relay','method','    def relay(self):','        return self.handler()'),invoke=E(p,'invoke','function','def invoke(callback):','    return callback()');C(direct,'self.handler',null,'dynamic-calls','The explicit call invokes the unknown value returned by a property, not its getter implementation.');C(plain,'self.normal',normal,'methods','Ordinary concrete own method.');C(relay,'self.handler',null,'dynamic-calls','Inherited property result has unknown callable implementation.');C(invoke,'callback',null,'dynamic-calls','Unknown callback argument.');
})]);
add('ts-overloads','typescript',['imports-exports','dynamic-calls'],[stage('ts-overloads','typescript','s0',{'format.ts':`
export function adapt(value: string): string;
export function adapt(value: number): string;
export function adapt(value: string | number) {
  return value + '';
}
export function run() { return adapt(3); }
export function invoke(callback: () => string) { return callback(); }
`},(E,C)=>{
 const p='format.ts';E(p,'adapt','function','export function adapt(value: string): string;','export function adapt(value: string): string;','','declaration-only');E(p,'adapt','function','export function adapt(value: number): string;','export function adapt(value: number): string;','','declaration-only');const impl=E(p,'adapt','function','export function adapt(value: string | number) {','}'),run=E(p,'run','function','export function run() { return adapt(3); }'),invoke=E(p,'invoke','function','export function invoke(callback: () => string) { return callback(); }');C(run,'adapt',impl,'imports-exports','Overload signatures are declarations; the single body is the concrete implementation.');C(invoke,'callback',null,'dynamic-calls','Unknown callback.');
})]);
add('py-base-scope','python',['methods','dynamic-calls','shadowing'],[stage('py-base-scope','python','s0',{'scope.py':`
class Parent:
    def calculate(self):
        return 10

def bind(Parent):
    class Local(Parent):
        def run(self):
            return self.calculate()
    return Local

class Child(Parent):
    class Parent:
        def calculate(self):
            return 99
    def run(self):
        return self.calculate()

def outside(receiver):
    return receiver.calculate()
`},(E,C)=>{
 const p='scope.py';E(p,'Parent','class','class Parent:','        return 10');const calculate=E(p,'Parent.calculate','method','    def calculate(self):','        return 10'),bind=E(p,'bind','function','def bind(Parent):','    return Local');void bind;E(p,'bind.Local','class','    class Local(Parent):','            return self.calculate()');const local=E(p,'bind.Local.run','method','        def run(self):','            return self.calculate()');E(p,'Child','class','class Child(Parent):','        return self.calculate()');E(p,'Child.Parent','class','    class Parent:','            return 99');E(p,'Child.Parent.calculate','method','        def calculate(self):','            return 99');const run=E(p,'Child.run','method','    def run(self):','        return self.calculate()'),outside=E(p,'outside','function','def outside(receiver):','    return receiver.calculate()');C(local,'self.calculate',null,'dynamic-calls','Base is an unknown parameter shadowing module Parent.');C(run,'self.calculate',calculate,'methods','Base binding precedes entry into Child body; nested Parent is a decoy.');C(outside,'receiver.calculate',null,'dynamic-calls','Unknown receiver.');
})]);
add('ts-type-value','typescript',['imports-exports','methods','dynamic-calls'],[stage('ts-type-value','typescript','s0',{
 'base.ts':'export class Parent {\n  calculate() { return 10; }\n}',
 'entry.ts':"import type { Parent as TypeOnly } from './base.js';\nimport { Parent as ValueBase } from './base.js';\nexport class Broken extends TypeOnly {\n  run() { return this.calculate(); }\n}\nexport class Valid extends ValueBase {\n  run() { return this.calculate(); }\n}\nexport interface Shape {\n  calculate(): number;\n}\nexport function outside(receiver: Shape) { return receiver.calculate(); }"
},(E,C)=>{
 E('base.ts','Parent','class','export class Parent {','}');const calculate=E('base.ts','Parent.calculate','method','  calculate() { return 10; }');E('entry.ts','Broken','class','export class Broken extends TypeOnly {','}');const broken=E('entry.ts','Broken.run','method','  run() { return this.calculate(); }','  run() { return this.calculate(); }','export class Broken extends TypeOnly {');E('entry.ts','Valid','class','export class Valid extends ValueBase {','}');const valid=E('entry.ts','Valid.run','method','  run() { return this.calculate(); }','  run() { return this.calculate(); }','export class Valid extends ValueBase {');E('entry.ts','Shape','interface','export interface Shape {','}','','declaration-only');E('entry.ts','Shape.calculate','method','  calculate(): number;','  calculate(): number;','','declaration-only');const outside=E('entry.ts','outside','function','export function outside(receiver: Shape) { return receiver.calculate(); }');C(broken,'this.calculate',null,'imports-exports','Type-only import is erased and cannot supply a value base; this intentionally invalid value use has no valid concrete target.');C(valid,'this.calculate',calculate,'methods','Value import supplies a unique concrete base.');C(outside,'receiver.calculate',null,'dynamic-calls','Interface shape does not identify a concrete implementation.');
})]);

const pyCaller='from facade import Root\nclass Request(Root):\n    def run(self):\n        return self.lookup()',pyStates=[
 {id:'s0',path:'base.py',body:'class Root:\n    def lookup(self):\n        return 1',facade:'from base import Root',kind:null,absent:[]},
 {id:'s1',path:'foundation.py',body:'class Root:\n    def lookup(self):\n        return 1',facade:'from foundation import Root',kind:'move',absent:['base.py']},
 {id:'s2',path:'foundation.py',body:'class Root:\n    pass',facade:'from foundation import Root',kind:'dependency-change',absent:[]},
 {id:'s3',path:'foundation.py',body:'class Root:\n    def lookup(self):\n        return 99',facade:'from foundation import Root',kind:'recreate',absent:[]}
];
add('py-base-history','python',['identity','freshness'],pyStates.map(s=>stage('py-base-history','python',s.id,{[s.path]:s.body,'facade.py':s.facade,'caller.py':pyCaller},(E,C)=>{
 E(s.path,'Root','class','class Root:',s.id==='s2'?'    pass':s.id==='s3'?'        return 99':'        return 1');const target=s.id==='s2'?null:E(s.path,'Root.lookup','method','    def lookup(self):',s.id==='s3'?'        return 99':'        return 1');E('caller.py','Request','class','class Request(Root):','        return self.lookup()');const run=E('caller.py','Request.run','method','    def run(self):','        return self.lookup()');C(run,'self.lookup',target,'freshness',target?'Current re-exported source base provides the method; caller bytes remain unchanged.':'Current source base has no lookup method; old target cannot remain current.');
},s.kind?{kind:s.kind,unchanged:['caller.py',...(s.id==='s1'?[]:['facade.py'])],absent:s.absent}:null)));
const tsCaller="import { Chosen } from './facade.js';\nexport class Request extends Chosen {\n  run() { return this.lookup(); }\n}",rootSource='export class Alpha { lookup() { return 11; } }\nexport class Beta { lookup() { return 22; } }';
add('ts-base-history','typescript',['freshness','imports-exports'],['s0','s1','s2'].map((id,i)=>stage('ts-base-history','typescript',id,{'roots.ts':i===2?rootSource.replace('lookup() { return 22; }','other() { return 22; }'):rootSource,'facade.ts':`export { ${i===0?'Alpha':'Beta'} as Chosen } from './roots.js';`,'caller.ts':tsCaller},(E,C)=>{
 E('roots.ts','Alpha','class','export class Alpha { lookup() { return 11; } }');const alpha=E('roots.ts','Alpha.lookup','method','export class Alpha { lookup() { return 11; } }');E('roots.ts','Beta','class',i===2?'export class Beta { other() { return 22; } }':'export class Beta { lookup() { return 22; } }');const beta=E('roots.ts',i===2?'Beta.other':'Beta.lookup','method',i===2?'export class Beta { other() { return 22; } }':'export class Beta { lookup() { return 22; } }');E('caller.ts','Request','class','export class Request extends Chosen {','}');const run=E('caller.ts','Request.run','method','  run() { return this.lookup(); }');C(run,'this.lookup',i===0?alpha:i===1?beta:null,'freshness',i===2?'Current selected base no longer declares lookup.':'Target follows current re-export while caller SHA remains unchanged.');
},i?{kind:'dependency-change',unchanged:['caller.ts',...(i===1?['roots.ts']:['facade.ts'])],absent:[]}:null)));

const manifest={schemaVersion:2,split:'heldout',date:'2026-11-28',origin:'authored',license:'Apache-2.0',authorId:'codex-root-unseen-v3',status:'PREPARED_UNREVIEWED',reviewPath:'review.json',thresholds:{resolvedPrecision:1,eligibleRecall:0.8,claimSupportPrecision:1,unsafeGuesses:0,authorityViolations:0,minEligible:20,minUnknown:12},cases:[]};
await fs.mkdir(root,{recursive:true});
for(const c of cases){const stages=[];for(const s of c.states){const dir=`${c.id}/${s.stageId}`;await fs.mkdir(root+'/'+dir+'/source',{recursive:true});const files=[];for(const [p,text]of Object.entries(s.files)){const artifact=dir+'/source/'+p;await fs.writeFile(root+'/'+artifact,text,{flag:'wx'});files.push({path:p,modulePrefix:p.replace(/\.[^.]+$/,'').replaceAll('/','.'),sha256:hash(text),artifact});}const goldPath=dir+'/gold.json',text=JSON.stringify(s.gold,null,2)+'\n';await fs.writeFile(root+'/'+goldPath,text,{flag:'wx'});stages.push({id:s.stageId,files,goldPath,goldSha256:hash(text),transition:s.transition});}manifest.cases.push({id:c.id,language:c.language,categories:c.categories,stages});}
const text=JSON.stringify(manifest,null,2)+'\n';await fs.writeFile(root+'/manifest.json',text,{flag:'wx'});await fs.writeFile(root+'/review.json',JSON.stringify({schemaVersion:1,corpusDigest:hash(text),status:'PENDING',reviewerId:null,producerOutputsSeen:null,scope:[],findings:[]},null,2)+'\n',{flag:'wx'});
const states=cases.flatMap(c=>c.states);console.log(JSON.stringify({projects:cases.length,states:states.length,entities:states.reduce((n,s)=>n+s.gold.entities.length,0),calls:states.reduce((n,s)=>n+s.gold.calls.length,0),eligible:states.reduce((n,s)=>n+s.gold.calls.filter(c=>c.target!==null).length,0)}));
