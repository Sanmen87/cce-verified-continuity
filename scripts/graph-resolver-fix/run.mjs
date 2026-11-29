// Reuse the frozen producer/scorer; classify its output explicitly as corrected-on-spent regression.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const baselinePath='evaluation/graph-adversarial/results.json',output='evaluation/graph-resolver-fix/results.json';
const baselineSha='cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02';
const allowed=new Set(['packages/core/src/native/scoped-resolver.ts','packages/core/src/native/indexer.ts','packages/core/src/evidence/builder.ts','packages/core/src/evidence/index.ts']);
const extras=['scripts/graph-resolver-fix/run.mjs','evaluation/graph-resolver-fix/protocol.md','tests/scoped-resolver-safety.test.ts','release/public-tests.json'];
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
const node=async(args)=>{const r=await exec(process.execPath,args,{windowsHide:true,maxBuffer:1048576});if(r.stdout)process.stdout.write(r.stdout);if(r.stderr)process.stderr.write(r.stderr);};
async function baselineAudit(){
 const bytes=await fs.readFile(baselinePath);assert.equal(sha(bytes),baselineSha,'Original baseline changed');const b=JSON.parse(bytes);const changes=[];
 for(const [file,hash] of Object.entries(b.inputHashes)){
  const actual=sha(await fs.readFile(file));if(actual===hash)continue;assert.ok(allowed.has(file),'Frozen scorer/gold/protocol changed: '+file);
  const old=await exec('git',['cat-file','blob',b.commit+':'+file],{encoding:'buffer',windowsHide:true,maxBuffer:16777216});assert.equal(sha(old.stdout),hash,'Original Git blob differs from baseline');changes.push({file,before:hash,after:actual});
 }assert.deepEqual(changes.map(c=>c.file).sort(),[...allowed].sort());return{baseline:b,audit:{file:baselinePath,sha256:baselineSha,commit:b.commit,unchangedInputs:Object.keys(b.inputHashes).length-changes.length,changedInputs:changes}};
}
const mode=process.argv[2],{baseline,audit}=await baselineAudit();
if(mode==='--prepare'){
 await node(['--experimental-strip-types','scripts/graph-adversarial/run.ts','--prepare']);const {root}=await read('.bench/graph-adversarial-latest.json');
 await fs.writeFile(root+'/regression-provenance.json',JSON.stringify({evaluationKind:'corrected-on-spent-regression',baseline:audit,extraHashes:Object.fromEntries(await Promise.all(extras.map(async f=>[f,sha(await fs.readFile(f))])))},null,2),{flag:'wx'});
}else if(mode==='--run'||mode==='--report'){
 const {root}=await read('.bench/graph-adversarial-latest.json'),p=await read(root+'/regression-provenance.json');assert.deepEqual(p.baseline,audit);
 for(const [file,hash] of Object.entries(p.extraHashes))assert.equal(sha(await fs.readFile(file)),hash,'Regression wrapper/protocol changed');
 if(mode==='--run')await node(['--experimental-strip-types','scripts/graph-adversarial/run.ts','--run']);
 else{
  const intermediate=root+'/template-report.json';await node(['--experimental-strip-types','scripts/graph-adversarial/report.ts',intermediate]);const r=await read(intermediate);
  const result={...r,evaluationKind:'corrected-on-spent-regression',newHeldout:false,promotion:false,baseline:audit,regressionProvenanceSha256:sha(await fs.readFile(root+'/regression-provenance.json')),regressionExtraHashes:p.extraHashes,templateReportSha256:sha(await fs.readFile(intermediate)),comparison:{native:{before:baseline.micro.native,after:r.micro.native},evidenceGraph:{before:baseline.micro.evidenceGraph,after:r.micro.evidenceGraph},claims:{before:baseline.micro.claims,after:r.micro.claims},temporal:{before:baseline.temporal,after:r.temporal}},limitations:['Same previously observed authored corpus and frozen gold/scorer; corrected-on-spent regression, not new heldout validation','Two safety guards and resolver cache identity changed; inherited/super lookup unchanged','Frozen UNKNOWN diagnostic coalescence remains; raw per-case target metrics retained','No LLM/provider requests, coding acceptance, fallback or release']};
  const text=JSON.stringify(result,null,2)+'\n';assert.ok(!/[A-Za-z]:[\\/]|Users[\\/]|Bearer /.test(text));await fs.writeFile(output,text,{flag:'wx'});console.log(JSON.stringify({output,classification:result.evaluationKind,gate:result.qualityGate}));
 }
}else if(mode==='--verify'){
 const r=await read(output);assert.equal(r.evaluationKind,'corrected-on-spent-regression');assert.equal(r.newHeldout,false);assert.equal(r.promotion,false);assert.deepEqual(r.baseline,audit);
 for(const [file,hash] of Object.entries({...r.inputHashes,...r.regressionExtraHashes}))assert.equal(sha(await fs.readFile(file)),hash,'Corrected-run input changed: '+file);
 assert.equal(r.status,'COMPLETED');assert.equal(r.qualityGate,'PASS');assert.equal(r.modelRequests,0);
 for(const arm of ['native','evidenceGraph']){const m=r.micro[arm];assert.equal(m.tp,24);assert.equal(m.fp,0);assert.equal(m.fn,3);assert.equal(m.eligible,27);assert.equal(m.unsafeGuesses,0);assert.equal(m.correctUnknown,16);assert.equal(m.resolvedPrecision,1);assert.equal(m.eligibleRecall,24/27);}
 assert.equal(r.micro.claims.supportPrecision,1);assert.deepEqual(r.temporal,baseline.temporal);
 console.log(JSON.stringify({status:'PASS',scope:'SAVED_CORRECTED_ON_SPENT_AUDIT',baselineSha256:baselineSha,changedCoreFiles:audit.changedInputs.length,baselineFrozenInputsRetained:Object.keys(baseline.inputHashes).length,unsafeGuesses:0,eligibleRecall:r.micro.native.eligibleRecall,modelRequests:0,reportSha256:sha(await fs.readFile(output))}));
}else throw Error('Use --prepare | --run | --report | --verify');
