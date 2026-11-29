export function adapt(value: string): string;
export function adapt(value: number): string;
export function adapt(value: string | number) {
  return value + '';
}
export function run() { return adapt(3); }
export function invoke(callback: () => string) { return callback(); }
