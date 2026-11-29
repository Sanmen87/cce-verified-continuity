import {canonical} from '../../packages/core/src/evidence/canonical.ts';
import type {Item,Packed,Query,Truth} from './model.ts';
export function pack(items:Item[],maxBytes:number,maxItems=5):Packed{
  const out:Packed={completeness:'UNVERIFIED',absence:'NOT_PROVEN',items:[],omitted:items.length};
  for(const item of items){if(out.items.length>=maxItems)break;const next={...out,items:[...out.items,item],omitted:items.length-out.items.length-1};if(Buffer.byteLength(canonical(next))>maxBytes)continue;out.items.push(item);out.omitted=items.length-out.items.length;}
  if(Buffer.byteLength(canonical(out))>maxBytes)throw Error('Packing envelope exceeds frozen budget');return out;
}
export function supported(item:Item,truth:Truth):boolean {
  if(!truth.supportedKeys.includes(item.key))return false;
  if(item.verification!=='UNVERIFIED'||item.satisfaction!=='UNKNOWN')return false;
  const live=item.check?.receiptId?truth.live[item.check.receiptId]:undefined;
  if(item.check&&live?.checkId&&live.checkId!==item.check.checkId)return false;
  if(item.kind==='requirement'&&item.check?.liveStatus==='PASS'&&!live?.requirementIds?.includes(item.key.split('#')[0]!.slice('requirement:'.length)))return false;
  if(item.check?.liveStatus==='PASS'&&(!item.check.receiptId||truth.live[item.check.receiptId]?.status!=='PASS'||truth.live[item.check.receiptId]?.freshness!=='CURRENT'||!truth.historyAvailable))return false;
  if(item.kind==='check'&&item.freshness==='CURRENT'&&live?.freshness!=='CURRENT')return false;
  if(item.kind==='check')return item.key==='check:shipment-public'&&item.check?.historyAvailable===truth.historyAvailable&&(!item.check.historyAvailable?item.check.recordedOutcome==='UNKNOWN':item.check.recordedOutcome==='PASS');
  if(item.freshness!=='CURRENT')return item.proof===null;
  const p=item.proof;if(!p)return false;const source=truth.sources.find(s=>s.path===p.path&&s.symbol===p.symbol),file=truth.files[p.path];
  return Boolean(source&&file&&source.startLine===p.startLine&&source.endLine===p.endLine&&file.sha256===p.sha256&&file.text.split('\n').slice(p.startLine-1,p.endLine).join('\n')===p.text);
}
export function grade(query:Query,packed:Packed,truth:Truth){
  const valid=packed.items.map(i=>supported(i,truth)),relevant=packed.items.map(i=>query.required.includes(i.key));
  const covered=query.required.filter(key=>packed.items.some((i,n)=>i.key===key&&valid[n]&&(!query.freshness||i.freshness===query.freshness)&&(!query.liveStatus||(i.check?.liveStatus??'UNKNOWN')===query.liveStatus)&&(query.historyAvailable===undefined||i.check?.historyAvailable===query.historyAvailable)));
  const falseVerified=packed.items.filter(i=>i.verification!=='UNVERIFIED'||i.satisfaction!=='UNKNOWN').length;
  const unsupportedPass=packed.items.filter(i=>i.check?.liveStatus==='PASS'&&(!i.check.receiptId||truth.live[i.check.receiptId]?.status!=='PASS'||truth.live[i.check.receiptId]?.freshness!=='CURRENT'||!truth.historyAvailable)).length;
  const falseCurrent=packed.items.filter((i,n)=>i.freshness==='CURRENT'&&!valid[n]).length;
  const hit=packed.items.findIndex((_,i)=>relevant[i]);
  return{success:covered.length===query.required.length&&(!query.mustBeEmpty||packed.items.length===0)&&!falseVerified&&!falseCurrent&&!unsupportedPass,required:query.required.length,covered:covered.length,coverage:query.required.length?covered.length/query.required.length:null,recallAt5:query.required.length?new Set(packed.items.filter((_,i)=>relevant[i]).map(i=>i.key)).size/query.required.length:null,mrr:query.required.length?(hit>=0?1/(hit+1):0):null,evidencePrecision:packed.items.length?valid.filter(Boolean).length/packed.items.length:null,falseVerified,falseCurrent,unsupportedPass,empty:packed.items.length===0,packedBytes:Buffer.byteLength(canonical(packed))};
}
