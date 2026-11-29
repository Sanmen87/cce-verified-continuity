export function ready() { return 7; }
export function unpack(bundle: [() => number, string]) {
  const [unpack] = bundle;
  return unpack();
}
export function destructure({ destructure }: { destructure: () => number }) {
  return destructure();
}
export function ordinary() { return ready(); }
export function outer() {
  function ready() { return 8; }
  return ready();
}
export function argument(ready: () => number) { return ready(); }
