export class Channel {
  public known() { return 1; }
  protected baseOnly() { return 2; }
}
export class Child extends Channel {
  known() { return 3; }
  run() { return this.baseOnly() + super.known() + this.known(); }
  public relay() { return this.baseOnly(); }
}
export function external(value: { known: () => number }) { return value.known(); }
