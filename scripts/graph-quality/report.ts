import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {sha256} from '../../packages/core/src/workspace.ts';
import {ENTITY_KINDS} from './model.ts';
import {loadDev} from './validate.ts';
import type {evaluate,metric} from './evaluate.ts';

type Result=ReturnType<typeof evaluate>;
type Metric=ReturnType<typeof metric>;
const read=async<T>(file:string):Promise<T>=>JSON.parse(await fs.readFile(file,'utf8')) as T;
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
function micro(metrics:Metric[]){
 const tp=sum(metrics.map(m=>m.tp)),fp=sum(metrics.map(m=>m.fp)),fn=sum(metrics.map(m=>m.fn));
 return{tp,fp,fn,expected:sum(metrics.map(m=>m.expected)),predicted:sum(metrics.map(m=>m.predicted)),duplicates:sum(metrics.map(m=>m.duplicates)),precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null};
}
function aggregate(results:Result[]){
 const r=results.map(r=>r.resolution),eligible=sum(r.map(r=>r.eligible)),attempted=sum(r.map(r=>r.attempted)),correct=sum(r.map(r=>r.correct));
 const claims=results.map(r=>r.claims);
 return{
  projects:results.length,
  entities:micro(results.map(r=>r.entities)),entitiesByKind:Object.fromEntries(ENTITY_KINDS.map(k=>[k,micro(results.map(r=>r.entitiesByKind[k]!))])),
  syntaxCalls:micro(results.map(r=>r.syntaxCalls)),callRelations:micro(results.map(r=>r.callRelations)),importRelations:micro(results.map(r=>r.importRelations)),inheritance:micro(results.map(r=>r.inheritance)),
  resolution:{eligible,attempted,correct,wrong:sum(r.map(r=>r.wrong)),abstained:eligible-attempted,accuracy:attempted?correct/attempted:null,coverage:eligible?attempted/eligible:null,recall:eligible?correct/eligible:null,unknownCases:sum(r.map(r=>r.unknownCases)),correctUnknown:sum(r.map(r=>r.correctUnknown)),unsafeGuess:sum(r.map(r=>r.unsafeGuess)),missingUnknown:sum(r.map(r=>r.missingUnknown))},
  claims:{...Object.fromEntries((['scored','outOfScope','validBinding','supportedDerivation','semanticSupported','semanticUnknown','semanticUnsupported','authorityViolations','bindingOnlyWouldAcceptWrong'] as const).map(k=>[k,sum(claims.map(c=>c[k]))])),
   declarationAndSyntaxCoverage:micro(claims.map(c=>c.declarationAndSyntaxCoverage)),staticKnownCoverage:micro(claims.map(c=>c.staticKnownCoverage)),
   byPredicate:['DECLARES_FUNCTION','DECLARES_TYPE','CONTAINS_CALL','STATICALLY_REFERENCES'].map(predicate=>{const rows=claims.flatMap(c=>c.byPredicate.filter(p=>p.predicate===predicate));return{predicate,...Object.fromEntries((['scored','supported','unknown','unsupported'] as const).map(k=>[k,sum(rows.map(r=>r[k]))]))};})},
 };
}

const {root}=await read<{root:string}>('.bench/graph-quality-dev-latest.json');
const freeze=await read<{date:string;commit:string;order:string[];hashes:Record<string,string>;environment:unknown;modelRequests:0}>(root+'/freeze.json');
assert.equal((await read<{status:string}>(root+'/queue.json')).status,'FINISHED','Do not summarize incomplete/invalid attempts as completed');
for(const [file,hash] of Object.entries(freeze.hashes))assert.equal(sha256(await fs.readFile(file)),hash,'Frozen input changed: '+file);
const data=await loadDev();assert.deepEqual(freeze.order,data.projects.map(p=>p.project.id));
const results:Result[]=[],artifacts:Record<string,string>={},projects:unknown[]=[];
for(const p of data.projects){
 const result=await read<{status:string;config:unknown;elapsedMs:number;result:Result}>(root+'/'+p.project.id+'/result.json');assert.equal(result.status,'COMPLETED');assert.equal(result.result.projectId,p.project.id);
 results.push(result.result);
 for(const file of ['observation.json','result.json','execution.json'])artifacts[p.project.id+'/'+file]=sha256(await fs.readFile(root+'/'+p.project.id+'/'+file));
 projects.push({...result,sourceFiles:p.project.files.map(f=>({path:f.path,sha256:f.sha256})),goldSha256:p.project.goldSha256});
}
artifacts['freeze.json']=sha256(await fs.readFile(root+'/freeze.json'));
const report={schemaVersion:1,date:freeze.date,status:'COMPLETED',evaluationKind:'dev',heldout:'NOT_PREPARED',fallback:'NOT_IMPLEMENTED',modelRequests:freeze.modelRequests,commit:freeze.commit,
 environment:freeze.environment,inputHashes:freeze.hashes,localArtifactHashes:artifacts,
 annotation:{basis:'manual-from-source',nativeOutputUsed:false,blindReview:false},
 limitations:['Four authored projects; single-author gold, not independent blind review','Only declared coverage matrix; runtime dispatch, temporal changes and retrieval packing NOT TESTED','No quality promotion thresholds; dev is spent calibration after viewing outputs','No LLM, coding acceptance or token-savings evidence'],
 micro:aggregate(results),byLanguage:Object.fromEntries(['python','typescript'].map(language=>[language,aggregate(results.filter(r=>r.language===language))])),projects};
const output=JSON.stringify(report,null,2)+'\n';
assert.ok(!/[A-Z]:[\\/]|Users[\\/]m\.sarov/.test(output),'Do not export local absolute paths');
const outputPath=process.argv[2]??'evaluation/graph-quality/dev-results.json';
await fs.writeFile(outputPath,output,{flag:'wx'});
console.log(JSON.stringify({output:outputPath,micro:report.micro},null,2));
