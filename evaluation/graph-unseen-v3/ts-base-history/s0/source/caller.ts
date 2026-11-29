import { Chosen } from './facade.js';
export class Request extends Chosen {
  run() { return this.lookup(); }
}
