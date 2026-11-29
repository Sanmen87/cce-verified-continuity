import assert from 'node:assert/strict';
import test from 'node:test';
import {loadDev} from '../graph-quality/validate.ts';
import {perfect} from '../graph-quality/synthetic.ts';
import {digest,evidence} from '../../packages/core/src/evidence/canonical.ts';
import {scoreTargets,type Prediction} from './metrics.ts';
import {evaluate} from './evaluate.ts';
import {load,reviewReady} from './validate.ts';
import type {Call,Case,Stage,StageGold} from './model.ts';
const dev=(await loadDev()).projects[0]!;
const call=(id:string,target:string|null):Call=>({id,caller:'caller',expression:id,occurrences:1,target,basis:target?'unique-static':'unknown',category:'shadowing',rationale:'unit control'});
const p=(expression:string,target:string|null,status:Prediction['status']='concrete'):Prediction=>({caller:'caller',expression,target,status,reason:'unit'});
function fixture(){
 const {annotation:_a,...base}=structuredClone(dev.gold);
 const gold:StageGold={...base,schemaVersion:2,split:'heldout',stageId:'control',calls:base.calls.map(c=>({...c,category:'shadowing'}))};
 const c:Case={id:dev.project.id,language:dev.project.language,categories:['shadowing'],stages:[]};
 const s:Stage={id:'control',files:dev.project.files.map(f=>({...f,artifact:'unused-unit'})),goldPath:'unused-unit',goldSha256:dev.project.goldSha256,transition:null};
 return{gold,c,s,o:perfect(dev)};
}
test('preflight checks source/gold SHA and unchanged-file transitions without running Native',async()=>{const d=await load();assert.equal(d.cases.length,8);assert.equal(d.cases.flatMap(c=>c.stages).length,14);assert.equal(d.cases.flatMap(c=>c.stages.flatMap(s=>s.gold.calls)).length,43);});
test('independent review gate rejects pending, self-review, exposed outputs and incomplete scope',async()=>{const d=await load();assert.throws(()=>reviewReady(d.manifest,{...d.review,status:'PENDING'},d.corpusDigest),/not ACCEPTED/);const r={...d.review,status:'ACCEPTED' as const,reviewerId:d.manifest.authorId,producerOutputsSeen:false,scope:d.cases.map(c=>c.spec.id)};assert.throws(()=>reviewReady(d.manifest,r,d.corpusDigest),/Distinct/);r.reviewerId='separate-reviewer';r.producerOutputsSeen=true;assert.throws(()=>reviewReady(d.manifest,r,d.corpusDigest),/precede/);r.producerOutputsSeen=false;r.scope=[];assert.throws(()=>reviewReady(d.manifest,r,d.corpusDigest),/every/);});
test('precision penalizes extra/dangling targets and contradictory guesses; recall is per eligible case',()=>{const r=scoreTargets([call('known','right'),call('dynamic',null)],[p('known','right'),p('known','wrong'),p('dynamic','broken','invalid'),p('extra','another')]);assert.equal(r.tp,1);assert.equal(r.fp,3);assert.equal(r.resolvedPrecision,0.25);assert.equal(r.eligibleRecall,0);assert.equal(r.unsafeGuessRate,1);assert.equal(r.invalidPredictions,1);});
test('empty and always-UNKNOWN do not earn resolution recall or missing-unknown credit',()=>{const gold=[call('known','right'),call('dynamic',null)],empty=scoreTargets(gold,[]),unknown=scoreTargets(gold,[p('known',null,'unknown'),p('dynamic',null,'unknown')]);assert.equal(empty.resolvedPrecision,null);assert.equal(empty.eligibleRecall,0);assert.equal(empty.correctUnknown,0);assert.equal(empty.missingUnknown,1);assert.equal(unknown.eligibleRecall,0);assert.equal(unknown.correctUnknown,1);});
test('physical duplicate predictions do not multiply semantic targets',()=>{const r=scoreTargets([call('known','right')],[p('known','right'),p('known','right')]);assert.equal(r.concrete,1);assert.equal(r.duplicatePredictions,1);assert.equal(r.resolvedPrecision,1);});
test('ideal old-dev observations calibrate the new evaluator, never the heldout producer',()=>{const f=fixture(),r=evaluate(f.c,f.s,f.gold,f.o);assert.equal(r.native.resolvedPrecision,1);assert.equal(r.evidenceGraph.eligibleRecall,1);assert.equal(r.claims.supportPrecision,1);assert.equal(r.native.correctUnknown,1);});
test('dangling Native target remains a concrete error instead of becoming UNKNOWN',()=>{const f=fixture(),edge=f.o.edges.find(e=>e.relation==='CALLS')!;edge.target='missing-target';const r=evaluate(f.c,f.s,f.gold,f.o);assert.equal(r.native.invalidPredictions,1);assert.equal(r.native.fp,1);assert.equal(r.native.fn,1);});
test('an in-scope Graph claim with a missing subject is counted as unsupported, not out of scope',()=>{const f=fixture(),c=f.o.projection.semantic.claims.find(c=>c.predicate==='DECLARES_FUNCTION')!;c.subject.nativeId='unknown-subject';const {id:_id,...body}=c;c.id=digest(body);f.o.projection.digest=digest(f.o.projection.semantic);const r=evaluate(f.c,f.s,f.gold,f.o);assert.ok(r.claims.unsupported>0);assert.ok(r.claims.supportPrecision!<1);});
test('duplicate claims cannot dilute an unsupported semantic claim',()=>{const f=fixture(),s=f.o.projection.semantic,c=s.claims.find(c=>c.predicate==='DECLARES_FUNCTION')!,copy=structuredClone(c);copy.logicalId=digest('duplicate logical ID');const {id:_id,...body}=copy;copy.id=digest(body);s.claims.push(copy);f.o.projection.digest=digest(s);const r=evaluate(f.c,f.s,f.gold,f.o);assert.equal(r.claims.supportPrecision,1);assert.equal(r.claims.duplicateSemanticClaims,1);});
for(const shared of [false,true])test('coherent wrong Graph target; shared Native mutation='+shared,()=>{
 const f=fixture(),s=f.o.projection.semantic,c=s.claims.find(c=>c.literal?.startsWith('CALLS:'))!,old=s.evidence.find(e=>e.type==='STATIC_RELATION'&&c.evidenceIds.includes(e.id))!;assert.ok(old.type==='STATIC_RELATION');const decoy=s.claims.find(c=>c.predicate==='DECLARES_FUNCTION'&&c.subject.label.endsWith('.duplicate'))!.subject;
 const {id:_old,...body}=old,replacement=evidence({...body,target:decoy.nativeId!});s.evidence=s.evidence.filter(e=>e.id!==old.id);s.evidence.push(replacement);c.evidenceIds=c.evidenceIds.map(id=>id===old.id?replacement.id:id).sort();c.object=structuredClone(decoy);c.literal='CALLS:'+decoy.nativeId;c.logicalId=digest([f.o.scope,c.subject.id,c.predicate,decoy.id]);const {id:_claim,...claim}=c;c.id=digest(claim);
 if(shared)f.o.edges.find(e=>e.source===old.source&&e.target===old.target&&e.relation==='CALLS')!.target=decoy.nativeId!;
 f.o.projection.digest=digest(s);const r=evaluate(f.c,f.s,f.gold,f.o);assert.equal(r.claims.unsupported,1);assert.ok(r.evidenceGraph.fp>=1);assert.equal(r.native.fp,shared?1:0);assert.equal(r.claims.authorityViolations,0);
});
