import * as api from './bridge.js';
import { finish as done } from './bridge.js';
export class Job extends api.Service {
  run() { return this.calculate(); }
}
export function finish() { return done(); }
