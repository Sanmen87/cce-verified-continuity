import { calibrate as tune } from './barrel.js';

export function run(value: number) {
  return tune(value);
}
