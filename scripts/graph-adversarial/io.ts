import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {relative} from '../graph-quality/validate.ts';
import {sha256} from '../../packages/core/src/workspace.ts';
import type {File} from './model.ts';
export function within(root:string,rel:string){relative(rel);const target=path.resolve(root,rel);assert.ok(target.startsWith(path.resolve(root)+path.sep),'Path escaped workspace');return target;}
export async function installState(root:string,previous:File[],next:File[],base:string){
 const realRoot=await fs.realpath(root),realBase=await fs.realpath(base);
 for(const f of previous.filter(f=>!next.some(n=>n.path===f.path))){const target=within(realRoot,f.path),stat=await fs.lstat(target);assert.ok(stat.isFile()&&!stat.isSymbolicLink(),'Refuse linked/non-file deletion');assert.ok((await fs.realpath(target)).startsWith(realRoot+path.sep));await fs.unlink(target);}
 for(const f of next){
  const src=within(realBase,f.artifact);assert.ok((await fs.realpath(src)).startsWith(realBase+path.sep),'Source artifact escaped corpus');assert.ok(!(await fs.lstat(src)).isSymbolicLink(),'Linked source artifact');
  const bytes=await fs.readFile(src);assert.equal(sha256(bytes),f.sha256,'Source plan hash mismatch');const target=within(realRoot,f.path);await fs.mkdir(path.dirname(target),{recursive:true});assert.ok((await fs.realpath(path.dirname(target)))===realRoot||(await fs.realpath(path.dirname(target))).startsWith(realRoot+path.sep));const stat=await fs.lstat(target).catch(()=>null);assert.ok(!stat||stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1,'Refuse linked/non-file replacement');await fs.writeFile(target,bytes);
 }
}
