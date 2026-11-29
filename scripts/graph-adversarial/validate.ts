import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {sha256} from '../../packages/core/src/workspace.ts';
import {relative,validateGold} from '../graph-quality/validate.ts';
import {CLASSES,legacyGold,type Loaded,type LoadedStage,type Manifest,type Review,type StageGold} from './model.ts';

const id=(s:unknown)=>assert.ok(typeof s==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(s),'Invalid bounded ID');
const keys=(o:unknown,want:string[])=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...want].sort());};
async function artifact(base:string,rel:string){
 relative(rel);const root=await fs.realpath(base);let current=root;
 for(const part of rel.split('/')){current=path.join(current,part);assert.ok(!(await fs.lstat(current)).isSymbolicLink(),'Linked artifact');}
 const real=await fs.realpath(current);assert.ok(real.startsWith(root+path.sep),'Artifact escaped corpus');return fs.readFile(real);
}
export function validateStageGold(g:StageGold){
 keys(g,['schemaVersion','projectId','stageId','split','language','entities','calls','imports','inheritance']);assert.equal(g.schemaVersion,2);assert.equal(g.split,'heldout');id(g.projectId);id(g.stageId);
 assert.ok(Array.isArray(g.calls));for(const c of g.calls){keys(c,['id','caller','expression','occurrences','target','basis','rationale','category']);assert.ok(CLASSES.includes(c.category));}
 validateGold(legacyGold(g));
}
export function reviewReady(manifest:Manifest,review:Review,corpusDigest:string){
 assert.equal(review.schemaVersion,1);assert.equal(review.corpusDigest,corpusDigest,'Review covers a different manifest');assert.equal(review.status,'ACCEPTED','Independent review is not ACCEPTED');
 assert.ok(review.reviewerId&&review.reviewerId!==manifest.authorId,'Distinct reviewer required');assert.equal(review.producerOutputsSeen,false,'Review must precede producer outputs');
 assert.deepEqual([...review.scope].sort(),manifest.cases.map(c=>c.id).sort(),'Review must cover every project');
 assert.equal(review.findings.length,0,'Resolve findings and review the final corpus before acceptance');
}
export async function load(base='evaluation/graph-adversarial'):Promise<Loaded>{
 const bytes=await artifact(base,'manifest.json'),manifest=JSON.parse(bytes.toString()) as Manifest;
 keys(manifest,['schemaVersion','split','date','origin','license','authorId','status','reviewPath','thresholds','cases']);assert.equal(manifest.schemaVersion,2);assert.equal(manifest.split,'heldout');assert.equal(manifest.origin,'authored');assert.equal(manifest.license,'Apache-2.0');assert.equal(manifest.status,'PREPARED_UNREVIEWED');id(manifest.authorId);
 assert.deepEqual(manifest.thresholds,{resolvedPrecision:1,eligibleRecall:0.8,claimSupportPrecision:1,unsafeGuesses:0,authorityViolations:0,minEligible:20,minUnknown:12});
 assert.ok(Array.isArray(manifest.cases)&&manifest.cases.length>=8&&manifest.cases.length<=100);const seen=new Set<string>(),cases:Loaded['cases']=[];
 for(const c of manifest.cases){
  keys(c,['id','language','categories','stages']);id(c.id);assert.ok(!seen.has(c.id));seen.add(c.id);assert.ok(['python','typescript'].includes(c.language));assert.ok(c.categories.length&&c.categories.every(k=>CLASSES.includes(k)));assert.ok(c.stages.length&&c.stages.length<=16);const ids=new Set<string>(),stages:LoadedStage[]=[];
  for(const s of c.stages){
   keys(s,['id','files','goldPath','goldSha256','transition']);id(s.id);assert.ok(!ids.has(s.id));ids.add(s.id);assert.ok(s.files.length&&s.files.length<=100);const sources:LoadedStage['sources']={},paths=new Set<string>();
   for(const f of s.files){keys(f,['path','modulePrefix','sha256','artifact']);relative(f.path);assert.ok(!paths.has(f.path));paths.add(f.path);assert.ok(f.modulePrefix.length>0);assert.match(f.sha256,/^[a-f0-9]{64}$/);const bytes=await artifact(base,f.artifact);assert.equal(sha256(bytes),f.sha256,'Source SHA');sources[f.path]={text:bytes.toString('utf8'),sha256:f.sha256};}
   const goldBytes=await artifact(base,s.goldPath);assert.equal(sha256(goldBytes),s.goldSha256,'Gold SHA');const gold=JSON.parse(goldBytes.toString()) as StageGold;validateStageGold(gold);assert.equal(gold.projectId,c.id);assert.equal(gold.stageId,s.id);assert.equal(gold.language,c.language);
   for(const e of gold.entities){const text=sources[e.path]?.text;assert.ok(text!==undefined,'Entity path missing');const lines=text.split('\n');assert.ok(e.endLine<=lines.length);assert.ok(lines[e.definitionLine-1]?.includes(e.name.split('.').at(-1)!),'Gold definition anchor');}
   for(const call of gold.calls)assert.ok(c.categories.includes(call.category),'Call category not declared');
   if(s.transition){keys(s.transition,['kind','unchanged','absent']);assert.ok(['rename','move','delete','recreate','dependency-change'].includes(s.transition.kind));const prev=stages.at(-1);assert.ok(prev,'Transition requires previous state');for(const p of s.transition.unchanged){relative(p);assert.ok(sources[p]&&prev.sources[p]);assert.equal(sources[p]!.sha256,prev.sources[p]!.sha256,'Unchanged source SHA');}for(const p of s.transition.absent){relative(p);assert.ok(prev.sources[p]&&!sources[p],'Absent file transition');}}
   else assert.equal(stages.length,0,'Only initial state may omit transition');
   stages.push({stage:s,gold,sources});
  }cases.push({spec:c,stages});
 }
 const all=cases.flatMap(c=>c.stages.flatMap(s=>s.gold.calls));assert.ok(all.filter(c=>c.target!==null).length>=manifest.thresholds.minEligible);assert.ok(all.filter(c=>c.target===null).length>=manifest.thresholds.minUnknown);
 for(const language of ['python','typescript']){const calls=cases.filter(c=>c.spec.language===language).flatMap(c=>c.stages.flatMap(s=>s.gold.calls));assert.ok(calls.filter(c=>c.target!==null).length>=8);assert.ok(calls.filter(c=>c.target===null).length>=6);}
 const review=JSON.parse((await artifact(base,manifest.reviewPath)).toString()) as Review;keys(review,['schemaVersion','corpusDigest','status','reviewerId','producerOutputsSeen','scope','findings']);assert.equal(review.corpusDigest,sha256(bytes));
 return{manifest,cases,review,corpusDigest:sha256(bytes)};
}
