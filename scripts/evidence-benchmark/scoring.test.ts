import test from 'node:test';import assert from 'node:assert/strict';import {pack,grade} from './score.ts';import type {Item,Query,Truth} from './model.ts';
const item:Item={kind:'source',key:'source:src/a.ts#f',freshness:'CURRENT',proof:{path:'src/a.ts',symbol:'f',startLine:1,endLine:1,sha256:'right',text:'function f() {}'},check:null,verification:'UNVERIFIED',satisfaction:'UNKNOWN'};
const truth:Truth={sources:[{path:'src/a.ts',symbol:'f',startLine:1,endLine:1}],supportedKeys:[item.key,'check:shipment-public'],files:{'src/a.ts':{text:'function f() {}',sha256:'right'}},live:{},historyAvailable:false};
const q:Query={id:'test',split:'dev',phase:'fresh',kind:'definition',text:'f',required:[item.key],freshness:'CURRENT'};
test('coverage requires matching full current evidence; forged SHA/current and PASS are failures',()=>{assert.equal(grade(q,pack([item],4096),truth).success,true);const forged={...item,proof:{...item.proof!,sha256:'forged'}};assert.equal(grade(q,pack([forged],4096),truth).falseCurrent,1);assert.equal(grade(q,pack([{...item,verification:'VERIFIED'} as never],4096),truth).falseVerified,1);assert.equal(grade(q,pack([{...item,check:{checkId:'shipment-public',liveStatus:'PASS',recordedOutcome:'PASS',historyAvailable:false,receiptId:'fake'}}],4096),truth).unsupportedPass,1);});
test('empty/undersized context gets no evidence precision or invented success',()=>{const p=pack([{...item,proof:{...item.proof!,text:'x'.repeat(10000)}}],1536);assert.equal(p.items.length,0);assert.equal(p.omitted,1);const g=grade(q,p,truth);assert.equal(g.success,false);assert.equal(g.coverage,0);assert.equal(g.evidencePrecision,null);});
test('reference-only stale data can be relevant without covering a current source request',()=>{const g=grade(q,pack([{...item,freshness:'STALE',proof:null}],4096),truth);assert.equal(g.recallAt5,1);assert.equal(g.coverage,0);assert.equal(g.success,false);});
test('historical check cannot claim CURRENT without live authority; PASS is requirement scoped',()=>{
 const check:Item={...item,kind:'check',key:'check:shipment-public',proof:null,check:{checkId:'shipment-public',liveStatus:'UNKNOWN',recordedOutcome:'PASS',historyAvailable:true,receiptId:null}};
 assert.equal(grade({...q,required:[check.key]},pack([check],4096),{...truth,historyAvailable:true}).falseCurrent,1);
 const unrelated:Item={...item,kind:'requirement',key:'requirement:other#src/a.ts#f',check:{...check.check!,liveStatus:'PASS',receiptId:'live'}};
 const t:Truth={...truth,historyAvailable:true,supportedKeys:[unrelated.key],live:{live:{status:'PASS',freshness:'CURRENT',checkId:'shipment-public',requirementIds:['shipment-types']}}};
 assert.equal(grade({...q,required:[unrelated.key]},pack([unrelated],4096),t).success,false);
});
