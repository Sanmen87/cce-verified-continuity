export class Base {
  execute() { return 1; }
  helper() { return this.execute(); }
}
export class Child extends Base {
  execute() { return 2; }
  run() { return this.execute() + this.helper() + super.execute(); }
}
export class Other {
  execute() { return 3; }
}
export function dynamic(receiver: { execute: () => number }) { return receiver.execute(); }
export function callback(run: () => number) { return run(); }
