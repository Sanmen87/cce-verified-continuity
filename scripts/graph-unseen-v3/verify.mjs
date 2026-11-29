// Saved-artifact arithmetic and immutability check. Not a new producer run or semantic oracle.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const base='evaluation/graph-unseen-v3',sha=b=>crypto.createHash('sha256').update(b).digest('hex'),r=JSON.parse(await fs.readFile(base+'/results.json','utf8'));
assert.equal(r.status,'COMPLETED');assert.equal(r.qualityGate,'FAIL');assert.equal(r.modelRequests,0);assert.equal(r.review.producerOutputsSeen,false);
for(const [file,h]of Object.entries(r.inputHashes))assert.equal(sha(await fs.readFile(file)),h,'Frozen input changed: '+file);
const coverage=JSON.parse(await fs.readFile(base+'/coverage.json','utf8')),groups={all:{tp:0,fp:0,eligible:0,resolved:0,unknown:0,unsafe:0},novel:{tp:0,fp:0,eligible:0,resolved:0,unknown:0,unsafe:0},control:{tp:0,fp:0,eligible:0,resolved:0,unknown:0,unsafe:0},'temporal-composition':{tp:0,fp:0,eligible:0,resolved:0,unknown:0,unsafe:0}};
let states=0,unsupported=0;
for(const p of r.projects)for(const s of p.stages){assert.equal(s.status,'COMPLETED');states++;assert.deepEqual(s.result.native,s.result.evidenceGraph);assert.equal(s.result.native.extra.length,0);const gold=JSON.parse(await fs.readFile(`${base}/${p.projectId}/${s.stageId}/gold.json`,'utf8'));
 for(const g of gold.calls){const row=s.result.native.rows.find(row=>row.id===g.id);assert.ok(row);const predictions=row.predictions.filter(p=>p.status!=='unknown'),group=coverage.calls.find(c=>c.projectId===p.projectId&&c.stageId===s.stageId&&c.callId===g.id).group;
  for(const name of ['all',group]){const x=groups[name];for(const pred of predictions){if(g.target!==null&&pred.target===g.target&&pred.status==='concrete')x.tp++;else x.fp++;}if(g.target!==null){x.eligible++;if(predictions.length===1&&predictions[0].target===g.target&&predictions[0].status==='concrete')x.resolved++;}else{x.unknown++;if(predictions.length)x.unsafe++;}}
 }
 for(const row of s.result.claims.rows.filter(row=>!row.explicitUnknown&&!row.supported)){unsupported++;assert.equal(row.semantic,'UNSUPPORTED');assert.equal(row.invalidBinding,false);assert.equal(row.invalidDerivation,false);assert.equal(row.authorityViolation,false);}
 if(s.transition){for(const row of s.transition.rows)assert.equal(row.expected,row.actual);assert.equal(s.transition.historyMissing,0);}
}
assert.equal(states,17);assert.equal(unsupported,7);assert.deepEqual(groups.all,{tp:20,fp:7,eligible:23,resolved:20,unknown:21,unsafe:7});assert.deepEqual(groups.novel,{tp:3,fp:7,eligible:6,resolved:3,unknown:8,unsafe:7});
for(const [name,x]of Object.entries(groups)){const m=name==='all'?r.micro.native:r.byGroup[name].native;assert.equal(m.resolvedPrecision,x.tp+x.fp?x.tp/(x.tp+x.fp):null);assert.equal(m.eligibleRecall,x.eligible?x.resolved/x.eligible:null);assert.equal(m.unsafeGuesses,x.unsafe);}
assert.equal(r.micro.claims.supportPrecision,170/177);assert.deepEqual(r.micro.entities,{tp:106,fp:0,fn:2,precision:1,recall:106/108});assert.ok(r.novelEntities.every(e=>e.delivered===false));assert.deepEqual(r.temporal,{expectedTransitions:5,transitions:5,checks:33,passed:33,failed:0,historyMissing:0,afterNotCurrent:0,complete:true});
console.log(JSON.stringify({status:'PASS',scope:'SAVED_V3_UNSEEN_ARTIFACT_AUDIT',baselineQuality:'FAIL',states,unsafeGuesses:7,novelPrecision:0.3,modelRequests:0,frozenInputs:Object.keys(r.inputHashes).length,reportSha256:sha(await fs.readFile(base+'/results.json'))}));
