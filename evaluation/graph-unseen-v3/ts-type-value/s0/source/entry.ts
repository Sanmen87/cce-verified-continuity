import type { Parent as TypeOnly } from './base.js';
import { Parent as ValueBase } from './base.js';
export class Broken extends TypeOnly {
  run() { return this.calculate(); }
}
export class Valid extends ValueBase {
  run() { return this.calculate(); }
}
export interface Shape {
  calculate(): number;
}
export function outside(receiver: Shape) { return receiver.calculate(); }
