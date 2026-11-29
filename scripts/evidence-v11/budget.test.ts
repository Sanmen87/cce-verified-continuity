import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {sha256} from '../../packages/core/src/workspace.ts';
import {pack,grade} from './score.ts';
import type {Item,Query,Truth,SourceGold} from './model.ts';
import type {ExplicitTaskContract} from '../../packages/core/src/index.ts';
import {validateTaskContract} from '../../packages/core/src/quality/tracker.ts';
test('authored pressure fixture genuinely exceeds both group budgets and rejects incomplete mandatory coverage',async()=>{
 const c=JSON.parse(await fs.readFile('evaluation/evidence-v11/pressure-corpus.json','utf8')) as {files:Record<string,string>;sourceGold:SourceGold[];contract:ExplicitTaskContract};validateTaskContract(c.contract);
 const gold=c.sourceGold.slice(0,4),items:Item[]=gold.map(s=>({key:'requirement:inventory-contract#'+s.path+'#'+s.symbol,kind:'requirement',freshness:'CURRENT',proof:{...s,sha256:sha256(c.files[s.path]!),text:c.files[s.path]!.split('\n').slice(s.startLine-1,s.endLine).join('\n')},check:null,verification:'UNVERIFIED',satisfaction:'UNKNOWN'}));
 const truth:Truth={sources:gold,supportedKeys:items.map(i=>i.key),files:Object.fromEntries(Object.entries(c.files).map(([p,text])=>[p,{text,sha256:sha256(text)}])),historyAvailable:false,live:{}};
 const query:Query={id:'pressure-preflight',split:'dev',phase:'fresh',kind:'requirement',text:'inventory-contract',required:items.map(i=>i.key),freshness:'CURRENT'};
 assert.equal(pack([items[0]!],4096).items.length,1);assert.equal(pack([items[0]!],1536).items.length,0);
 for(const budget of [4096,1536]){const packed=pack(items,budget),score=grade(query,packed,truth);assert.ok(packed.omitted>0);assert.equal(score.success,false);assert.ok(score.covered<score.required);assert.equal(score.falseCurrent,0);assert.equal(score.falseVerified,0);assert.equal(packed.completeness,'UNVERIFIED');assert.ok(score.packedBytes<=budget);}
});
