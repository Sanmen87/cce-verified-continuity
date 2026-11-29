export const scale = (value: number) => value * 2;

export function adjust(value: number) {
  return scale(value) + 1;
}
