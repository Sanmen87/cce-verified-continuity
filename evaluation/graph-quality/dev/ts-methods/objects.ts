export interface Runner {
  execute(): number;
}

export class Base {
  execute() { return 1; }
}

export class Child extends Base {
  execute() { return 2; }
  run() { return this.execute(); }
}

export class Other {
  execute() { return 3; }
}

export function dispatch(receiver: Runner) {
  return receiver.execute();
}
