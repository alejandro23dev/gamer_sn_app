/** ¿La versión a es anterior a b? Se compara número a número: 1.9.0 es anterior a 1.10.0 */
export function isOlder(a: string, b: string): boolean {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff) return diff < 0;
  }
  return false;
}
