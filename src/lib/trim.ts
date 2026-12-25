// Recortar un video antes de publicarlo: qué trozo se queda. Los tiempos van en segundos.
export type Trim = { start: number; end: number };

/** Lo más corto que puede quedar */
export const MIN_TRIM = 1;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * El trozo después de arrastrar `delta` segundos el principio, el final o el trozo entero. Si queda más largo que `max`, el otro
 * extremo va detrás
 */
export function dragTrim({ start, end }: Trim, part: 'start' | 'end' | 'all', delta: number, duration: number, max: number): Trim {
  if (part === 'start') {
    const next = clamp(start + delta, 0, end - MIN_TRIM);
    return { start: next, end: Math.min(end, next + max) };
  }
  if (part === 'end') {
    const next = clamp(end + delta, start + MIN_TRIM, duration);
    return { start: Math.max(start, next - max), end: next };
  }
  const length = end - start;
  const next = clamp(start + delta, 0, duration - length);
  return { start: next, end: next + length };
}

/** undefined si se queda entero: no hay nada que cortar */
export const cleanTrim = ({ start, end }: Trim, duration: number): Trim | undefined =>
  (start < 0.1 && end > duration - 0.1 ? undefined : { start, end });
