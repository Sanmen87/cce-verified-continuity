import defaultFn from './left.js';
import * as ns from './barrel.js';
import { chosen as alias } from './barrel.js';

export function run() {
  return defaultFn() + ns.chosen() + alias() + ns.named();
}
export function dynamic(ns: { chosen: () => number }) {
  return ns.chosen();
}
