// Read-only saved-artifact arithmetic/immutability audit; not another producer run or semantic oracle.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const r=JSON.parse(await fs.readFile('evaluation/graph-adversarial/results.json','utf8'));
assert.equal(r.status,'COMPLETED');assert.equal(r.qualityGate,'FAIL');assert.equal(r.modelRequests,0);
for(const [file,hash]of Object.entries(r.inputHashes))assert.equal(sha(await fs.readFile(file)),hash,'Changed frozen input: '+file);
let tp=0,fp=0,eligible=0,resolved=0,unknown=0,unsafe=0;
for(const p of r.projects)for(const s of p.stages){assert.equal(s.status,'COMPLETED');assert.deepEqual(s.result.native,s.result.evidenceGraph,'Natural Native/Graph metrics differ');assert.equal(s.result.native.extra.length,0);const goldPath=`evaluation/graph-adversarial/${p.projectId}/${s.result.stageId}/gold.json`,gold=JSON.parse(await fs.readFile(goldPath,'utf8'));
 for(const c of gold.calls){const row=s.result.native.rows.find(row=>row.id===c.id);assert.ok(row);const concrete=row.predictions.filter(p=>p.status!=='unknown');for(const p of concrete){if(c.target!==null&&p.target===c.target&&p.status==='concrete')tp++;else fp++;}if(c.target!==null){eligible++;if(concrete.length===1&&concrete[0].target===c.target&&concrete[0].status==='concrete')resolved++;}else{unknown++;if(concrete.length)unsafe++;}}
 for(const row of s.result.claims.rows.filter(row=>!row.supported&&!row.explicitUnknown)){assert.equal(row.semantic,'UNSUPPORTED');assert.equal(row.invalidBinding,false);assert.equal(row.invalidDerivation,false);assert.equal(row.authorityViolation,false);}
 if(s.transition){for(const row of s.transition.rows)assert.equal(row.actual,row.expected);assert.equal(s.transition.historyMissing,0);}
}
assert.deepEqual({tp,fp,eligible,resolved,unknown,unsafe},{tp:24,fp:3,eligible:27,resolved:24,unknown:16,unsafe:3});
assert.equal(r.micro.native.resolvedPrecision,tp/(tp+fp));assert.equal(r.micro.native.eligibleRecall,resolved/eligible);assert.equal(r.micro.native.unsafeGuessRate,unsafe/unknown);
assert.equal(r.micro.claims.supportPrecision,132/135);assert.deepEqual(r.temporal,{transitions:6,checks:25,passed:25,failed:0,historyMissing:0,afterNotCurrent:0,complete:true});
console.log(JSON.stringify({status:'PASS',scope:'SAVED_ARTIFACT_AUDIT_NOT_NEW_HELDOUT',projects:r.projects.length,states:14,semanticBaseline:'FAIL',unsafeGuesses:unsafe,frozenFiles:Object.keys(r.inputHashes).length,modelRequests:0,reportSha256:sha(await fs.readFile('evaluation/graph-adversarial/results.json'))}));
