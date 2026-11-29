import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sha256} from '../../packages/core/src/workspace.ts';
import {load,reviewReady} from '../graph-adversarial/validate.ts';
import type {Coverage} from '../graph-unseen-v3/preflight.ts';
const exec=promisify(execFile);
export const PREVIOUS=process.argv.includes('--previous');
export const BASE=PREVIOUS?'evaluation/graph-adversarial':'evaluation/graph-unseen-v3';
export const POINTER=PREVIOUS?'.bench/graph-semantic-facts-previous-latest.json':'.bench/graph-semantic-facts-latest.json';
export const OUTPUT=PREVIOUS?'evaluation/graph-semantic-facts/previous-corpus-results.json':'evaluation/graph-semantic-facts/results.json';
export const GROUPS=PREVIOUS?[]:['novel','control','temporal-composition'] as const;
export const HISTORICAL=[
 ['evaluation/graph-adversarial/results.json','cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02'],
 ['evaluation/graph-resolver-fix/results.json','ad7d2ba42c75b4325299894bace4204b505c24fad73a6ddf3cba5a10e8b78b73'],
 ['evaluation/graph-inheritance-v3/results.json','726fef374590d14b98a9cc6d8b5531eaad644514b4dd3b77b06d2482e6494c42'],
 ['evaluation/graph-unseen-v3/results.json','66a13208c7f9e8eef94313fcf8f2815f441ed6e5413f7d11d1b6af80ed877677'],
 ['evaluation/graph-binding-v4/results.json','7f54a4b382535aeba28a3a2b6ba90b04198b5583591b257695396d557cba8f6b'],
 ['evaluation/graph-binding-v4/previous-corpus-results.json','e7a9583d6f1caeb5832cc99c0a4b8a9330dc1d60e3e6f88642d26be18540f784'],
] as const;
// Only these runtime/whitelist differences are authorized; all corpus/scorer bytes stay fixed.
const allowed=new Set(['packages/core/src/native/contracts.ts','packages/core/src/native/languages/python.ts','packages/core/src/native/languages/tree-sitter.ts','packages/core/src/native/languages/typescript.ts','packages/core/src/native/scoped-resolver.ts','packages/core/src/native/indexer.ts','packages/core/src/evidence/builder.ts','packages/core/src/evidence/index.ts','release/public-tests.json']);
export const read=async<T>(file:string):Promise<T>=>JSON.parse(await fs.readFile(file,'utf8')) as T;
export async function auditedData(){
 const historical=[];
 for(const [file,hash]of HISTORICAL){
  const bytes=await fs.readFile(file);assert.equal(sha256(bytes),hash,'Historical result changed: '+file);
  const r=JSON.parse(bytes.toString()) as {commit:string;inputHashes:Record<string,string>;regressionExtraHashes?:Record<string,string>;extraHashes?:Record<string,string>},changed=[];
  const inputs={...r.inputHashes,...r.regressionExtraHashes,...r.extraHashes};
  for(const [f,h]of Object.entries(inputs)){
   const current=sha256(await fs.readFile(f));if(current===h)continue;
   assert.ok(allowed.has(f),'Unexpected historical input drift: '+f);
   const old=await exec('git',['cat-file','blob',r.commit+':'+f],{windowsHide:true,encoding:'buffer',maxBuffer:16777216});assert.equal(sha256(old.stdout),h,'Historical blob mismatch: '+f);
   changed.push({file:f,before:h,after:current});
  }
  historical.push({file,sha256:hash,commit:r.commit,retainedInputs:Object.keys(inputs).length,changedInputs:changed});
 }
 const data=await load(BASE);reviewReady(data.manifest,data.review,data.corpusDigest);
 let coverage:Coverage={schemaVersion:1,date:'2026-11-29',classification:'spent',primary:'all',calls:[],novelEntities:[]};
 if(!PREVIOUS){
  coverage=await read<Coverage>(BASE+'/coverage.json');
  const review=await read<{status:string;producerOutputsSeen:boolean;reviewerId:string;hashes:Record<string,string>}>(BASE+'/review-package.json');
  assert.equal(review.status,'ACCEPTED');assert.equal(review.producerOutputsSeen,false);assert.equal(review.reviewerId,data.review.reviewerId);
  for(const [f,h]of Object.entries(review.hashes))assert.equal(sha256(await fs.readFile(BASE+'/'+f)),h,'Reviewed package changed');
 }
 return{...data,coverage,historical};
}
