export function route() { return 10; }
export function outer() {
  function route() { return 20; }
  return route();
}
export function parameter(route: () => number) {
  return route();
}
export function recurse(recurse: () => number) {
  return recurse();
}
export function recursion(n: number): number {
  return n === 0 ? 1 : recursion(n - 1);
}
export function rebind(callback: () => number) {
  const route = callback;
  return route();
}
export function ordinary() { return route(); }
