import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {ContextEngine,EvidenceGraph} from '../../packages/core/src/index.ts';
import {fixture} from '../../tests/helpers.ts';
import {retrieve} from './adapters.ts';

test('v1.1 client delivers missing metadata without live Native chunks or full snapshot export',async t=>{
 const root=await fixture(t);await fs.writeFile(path.join(root,'signal.ts'),'export function signal() { return 1; }\n');
 const engine=await ContextEngine.open(root,{config:{retrieval:{backend:'hybrid-native'},hybrid:{enableVector:false}}});
 try{const graph=EvidenceGraph.open(engine,{experimental:true})!;await graph.rebuild();graph.exportSnapshot=()=>{throw Error('Full export forbidden');};
  const input={kind:'definition' as const,text:'signal',path:'signal.ts'};
  const fresh=await retrieve(engine,graph,'projection',input);assert.equal(fresh.items[0]?.freshness,'CURRENT');assert.match(fresh.items[0]!.proof!.text,/return 1/);
  await fs.unlink(path.join(root,'signal.ts'));await engine.native!.index.refresh();const missing=await retrieve(engine,graph,'projection',input);
  assert.equal(missing.items.length,1);assert.equal(missing.items[0]?.freshness,'MISSING');assert.equal(missing.items[0]?.sourceAvailable,false);assert.equal(missing.items[0]?.proof,null);assert.equal(missing.items[0]?.verification,'UNVERIFIED');assert.equal(missing.items[0]?.satisfaction,'UNKNOWN');
 }finally{engine.close();}
});
