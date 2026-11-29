import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {sha256} from '../../packages/core/src/workspace.ts';
import {load,reviewReady} from '../graph-adversarial/validate.ts';
export const BASE='evaluation/graph-unseen-v3';
export const PACKAGE=['manifest.json','coverage.json','protocol.md','README.md'] as const;
export const GROUPS=['novel','control','temporal-composition'] as const;
export type Group=typeof GROUPS[number];
export interface Coverage {schemaVersion:1;date:string;classification:string;primary:string;calls:{projectId:string;stageId:string;callId:string;group:Group}[];novelEntities:{projectId:string;stageId:string;entityId:string}[]}
export async function preflight(){
 const data=await load(BASE),coverage=JSON.parse(await fs.readFile(BASE+'/coverage.json','utf8')) as Coverage;assert.equal(coverage.schemaVersion,1);assert.equal(coverage.classification,'manual-before-producer-output');
 const keys=new Set<string>();for(const row of coverage.calls){assert.ok(GROUPS.includes(row.group));const c=data.cases.find(c=>c.spec.id===row.projectId),s=c?.stages.find(s=>s.stage.id===row.stageId);assert.ok(s?.gold.calls.some(c=>c.id===row.callId),'Coverage points outside gold');const key=JSON.stringify([row.projectId,row.stageId,row.callId]);assert.ok(!keys.has(key),'Duplicate coverage case');keys.add(key);}
 const calls=data.cases.flatMap(c=>c.stages.flatMap(s=>s.gold.calls));assert.equal(keys.size,calls.length);assert.equal(calls.length,44);assert.equal(calls.filter(c=>c.target!==null).length,23);
 const groupCounts=Object.fromEntries(GROUPS.map(g=>[g,coverage.calls.filter(c=>c.group===g).length]));assert.deepEqual(groupCounts,{novel:14,control:23,'temporal-composition':7});
 for(const row of coverage.novelEntities)assert.ok(data.cases.find(c=>c.spec.id===row.projectId)?.stages.find(s=>s.stage.id===row.stageId)?.gold.entities.some(e=>e.id===row.entityId));assert.equal(coverage.novelEntities.length,2);
 const pinBytes=await fs.readFile('evaluation/graph-inheritance-v3/results.json');assert.equal(sha256(pinBytes),'726fef374590d14b98a9cc6d8b5531eaad644514b4dd3b77b06d2482e6494c42');const pin=JSON.parse(pinBytes.toString()) as {commit:string;inputHashes:Record<string,string>};
 for(const [f,h]of Object.entries(pin.inputHashes).filter(([f])=>f.startsWith('packages/')))assert.equal(sha256(await fs.readFile(f)),h,'Runtime changed after v3 pin: '+f);
 return{...data,coverage,groupCounts,runtimePin:{file:'evaluation/graph-inheritance-v3/results.json',sha256:sha256(pinBytes),commit:pin.commit},packageHashes:Object.fromEntries(await Promise.all(PACKAGE.map(async f=>[f,sha256(await fs.readFile(BASE+'/'+f))])))};
}
export async function assertReviewed(data:Awaited<ReturnType<typeof preflight>>){
 reviewReady(data.manifest,data.review,data.corpusDigest);
 const p=JSON.parse(await fs.readFile(BASE+'/review-package.json','utf8')) as {schemaVersion:number;status:string;reviewerId:string;producerOutputsSeen:boolean;hashes:Record<string,string>};
 assert.equal(p.schemaVersion,1);assert.equal(p.status,'ACCEPTED');assert.equal(p.reviewerId,data.review.reviewerId);assert.equal(p.producerOutputsSeen,false);assert.deepEqual(p.hashes,data.packageHashes,'Review package changed; re-review required');
}
