interface NativeLinked {
  subject:{nativeId:string|null};object:{nativeId:string|null}|null;
}
/** Reorder a bounded reply for packing; never mutate the raw graph/cursor order. */
export function byNativeRank<T extends NativeLinked>(claims:readonly T[],nativeIds:readonly string[]=[]):T[]{
  const ranks=new Map<string,number>();
  for(const id of nativeIds)if(!ranks.has(id))ranks.set(id,ranks.size);
  const rank=(claim:T)=>Math.min(ranks.get(claim.subject.nativeId??'')??ranks.size,ranks.get(claim.object?.nativeId??'')??ranks.size);
  return [...claims].sort((a,b)=>rank(a)-rank(b));
}
