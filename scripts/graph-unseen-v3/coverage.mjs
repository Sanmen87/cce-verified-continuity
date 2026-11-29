// Pre-output manual novelty classification; no producer/evaluator access.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='evaluation/graph-unseen-v3',manifest=JSON.parse(await fs.readFile(base+'/manifest.json','utf8'));
const novel={
 'py-unpack':['unpack::unpack','iterate::iterate'],
 'ts-unpack':['unpack::unpack','destructure::destructure'],
 'py-receiver':['Channel.external::self.known'],
 'ts-modifiers':['Child.run::this.baseOnly','Child.run::super.known','Child.relay::this.baseOnly'],
 'py-route':['Job.run::self.calculate'],
 'ts-route':['Job.run::this.calculate'],
 'py-descriptor':['Mailbox.direct::self.handler','Child.relay::self.handler'],
 'ts-overloads':['run::adapt'],
 'ts-type-value':['Broken.run::this.calculate']
};
const calls=[],novelEntities=[];
for(const c of manifest.cases)for(const s of c.stages){const g=JSON.parse(await fs.readFile(base+'/'+s.goldPath,'utf8')),names=new Map(g.entities.map(e=>[e.id,e.name]));
 for(const call of g.calls){const key=names.get(call.caller)+'::'+call.expression,group=c.id.endsWith('-history')?'temporal-composition':(novel[c.id]??[]).includes(key)?'novel':'control';calls.push({projectId:c.id,stageId:s.id,callId:call.id,group});}
 if(c.id==='ts-overloads')for(const e of g.entities.filter(e=>e.role==='declaration-only'))novelEntities.push({projectId:c.id,stageId:s.id,entityId:e.id});
}
assert.equal(calls.length,44);const groups=Object.fromEntries(['novel','control','temporal-composition'].map(group=>[group,calls.filter(c=>c.group===group).length]));assert.equal(groups.novel,14);
await fs.writeFile(base+'/coverage.json',JSON.stringify({schemaVersion:1,date:'2026-11-28',classification:'manual-before-producer-output',primary:'all-cases-with-separate-novel-controls-temporal',calls,novelEntities},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(groups));
