import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256} from '../../packages/core/src/workspace.ts';
import {perfect} from '../graph-quality/synthetic.ts';
import {evaluate as frozenEvaluate} from '../graph-adversarial/evaluate.ts';
import {legacyGold,legacyProject,type Case,type Stage,type StageGold} from '../graph-adversarial/model.ts';
import {preflight} from './preflight.ts';
import {evaluate} from './evaluate.ts';

// Dedicated synthetic calibration source. Never indexes or evaluates held-out source with Native.
function control(){
 const text='def probe(left, right):\n    return left() + right()\n',entity={id:'probe.py::probe@1',path:'probe.py',name:'probe',kind:'function' as const,definitionLine:1,endLine:2,evidenceStartLine:1,role:'implementation' as const};
 const g:StageGold={schemaVersion:2,split:'heldout',projectId:'unit-control',stageId:'s0',language:'python',entities:[entity],calls:['left','right'].map(expression=>({id:entity.id+'::'+expression,caller:entity.id,expression,occurrences:1,target:null,basis:'unknown',category:'dynamic-calls',rationale:'Independent unknown callable parameter.'})),imports:[],inheritance:[]};
 const s:Stage={id:'s0',files:[{path:'probe.py',modulePrefix:'probe',sha256:sha256(text),artifact:'unused'}],goldPath:'unused',goldSha256:'unit',transition:null},c:Case={id:'unit-control',language:'python',categories:['dynamic-calls'],stages:[s]};
 const o=perfect({project:legacyProject(c,s),gold:legacyGold(g),sources:{'probe.py':{text,sha256:sha256(text)}}});return{c,s,g,o};
}
test('preflight validates all hashes, transition invariants, review package hashes and runtime pin without a producer',async()=>{const d=await preflight();assert.equal(d.cases.length,12);assert.equal(d.cases.flatMap(c=>c.stages).length,17);assert.deepEqual(d.groupCounts,{novel:14,control:23,'temporal-composition':7});});
test('two unknown expressions under one caller remain separate diagnostic units',()=>{const {c,s,g,o}=control(),old=frozenEvaluate(c,s,g,o),r=evaluate(c,s,g,o);assert.equal(old.claims.duplicateSemanticClaims,1);assert.equal(r.claims.duplicateSemanticClaims,0);assert.equal(r.claims.explicitUnknown,2);assert.equal(r.native.correctUnknown,2);assert.equal(r.evidenceGraph.correctUnknown,2);assert.equal(r.claims.supportPrecision,1);});
test('a dangling or malformed target is still invalid, never sanitized into UNKNOWN',()=>{const {c,s,g,o}=control(),node=o.nodes.find(n=>n.kind==='unresolved')!;node.kind='property';const r=evaluate(c,s,g,o);assert.equal(r.native.invalidPredictions,1);assert.equal(r.native.unsafeGuesses,1);assert.equal(r.claims.unsupported,1);assert.ok(r.claims.supportPrecision!<1);});
test('diagnostic correction preserves target primary metrics and concrete support on calibration',()=>{const {c,s,g,o}=control(),old=frozenEvaluate(c,s,g,o),r=evaluate(c,s,g,o);assert.deepEqual(r.native,old.native);assert.deepEqual(r.evidenceGraph,old.evidenceGraph);assert.equal(r.claims.concrete,old.claims.concrete);assert.equal(r.claims.supported,old.claims.supported);assert.equal(r.claims.supportPrecision,old.claims.supportPrecision);});
