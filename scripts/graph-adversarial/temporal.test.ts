import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {loadDev} from '../graph-quality/validate.ts';
import {perfect} from '../graph-quality/synthetic.ts';
import {scoreTransition} from './temporal.ts';
import {within,installState} from './io.ts';
import type {Claim,ClaimView,SearchResult} from '../../packages/core/src/evidence/contracts.ts';
import {sha256} from '../../packages/core/src/workspace.ts';
const dev=(await loadDev()).projects[0]!;
function page(claims:Claim[],freshness:(c:Claim)=>ClaimView['freshness'],current:boolean):SearchResult{return{status:'AVAILABLE',claims:claims.map(c=>({...c,freshness:freshness(c),reasons:[],relatedChecks:[],requirementSatisfaction:'UNKNOWN',trusted:false})),snapshot:'unit',scope:{projectId:'unit',sessionId:'unit',branchId:'unit'},completeness:'UNVERIFIED',coverage:null,truncated:false,stopReason:'complete',omitted:0,nextCursor:null,sourceSnapshotCurrent:current,trusted:false,binding:null,evidence:[],sourceBodies:[],evidenceOmitted:0,bodyOmitted:0};}
test('dependency-only change stales static relations while caller declaration stays current',()=>{
 const prev=perfect(dev),current=structuredClone(prev);current.sources['maths.py']!.sha256=sha256('changed dependency');current.projection.semantic.sourceSnapshot=sha256('changed snapshot');
 const refs=new Map(prev.projection.semantic.evidence.map(e=>[e.id,e]));const fresh=(c:Claim)=>c.evidenceIds.some(id=>{const e=refs.get(id);return e?.type==='SOURCE_SPAN'&&e.path==='maths.py'||e?.type==='STATIC_RELATION';})?'STALE' as const:'CURRENT' as const;
 const claims=prev.projection.semantic.claims,history=claims.map(c=>({claimId:c.id,versions:[{claim:c}]}));const r=scoreTransition(prev,current,[page(claims,fresh,false)],[page(claims,()=> 'CURRENT',true)],history);assert.equal(r.failed,0);assert.equal(r.historyMissing,0);assert.ok(r.rows.some(row=>row.predicate==='STATICALLY_REFERENCES'&&row.expected==='STALE'));assert.ok(r.rows.some(row=>row.predicate==='DECLARES_FUNCTION'&&row.expected==='CURRENT'));
 const wrong=scoreTransition(prev,current,[page(claims,()=> 'CURRENT',true)],[],[]);assert.ok(wrong.failed>0);assert.equal(wrong.afterQueryComplete,false);assert.ok(wrong.historyMissing>0);
});
test('deleted source expects MISSING; history is not current source',()=>{const prev=perfect(dev),current=structuredClone(prev);delete current.sources['maths.py'];current.projection.semantic.sourceSnapshot=sha256('deleted');const r=scoreTransition(prev,current,[],[],[]);assert.ok(r.rows.some(row=>row.expected==='MISSING'&&row.actual==='NOT_DELIVERED'));assert.ok(r.failed>0);});
test('workspace path policy rejects traversal and Windows paths on every platform',()=>{for(const bad of ['../secret','/tmp/out','C:/secret','..\\secret','sub/../../secret'])assert.throws(()=>within(path.resolve('.bench/guard-unit'),bad));});
test('state installation copies only hashed sources and deletes only previous manifest files',async()=>{
 const base=path.resolve('.bench/graph-adversarial-unit-'+randomUUID());assert.ok(base.startsWith(path.resolve('.bench')+path.sep));await fs.mkdir(base+'/sources',{recursive:true});await fs.mkdir(base+'/workspace');
 try{await fs.writeFile(base+'/sources/a.py','value = 1\n');await fs.writeFile(base+'/workspace/sentinel','keep');const f={path:'a.py',artifact:'a.py',modulePrefix:'a',sha256:sha256('value = 1\n')};await installState(base+'/workspace',[],[f],base+'/sources');assert.equal(await fs.readFile(base+'/workspace/a.py','utf8'),'value = 1\n');await installState(base+'/workspace',[f],[],base+'/sources');assert.equal(await fs.readFile(base+'/workspace/sentinel','utf8'),'keep');await assert.rejects(fs.stat(base+'/workspace/a.py'));await assert.rejects(installState(base+'/workspace',[],[{...f,sha256:sha256('wrong')}],base+'/sources'),/hash mismatch/);}
 finally{const real=await fs.realpath(base);assert.ok(real.startsWith(await fs.realpath('.bench')+path.sep));await fs.rm(real,{recursive:true});}
});
