// Fechas tal como se muestran
const DAY = 86400000;

/** "Visto hace 5 min", "Visto ayer"... */
export function lastSeen(value: string, now = Date.now()) {
  const date = new Date(value);
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return 'Se desconectó hace un momento';
  if (minutes < 60) return `Se desconectó hace ${minutes} min`;
  if (minutes < 24 * 60) return `Se desconectó hace ${Math.floor(minutes / 60)} h`;
  const days = Math.floor((now - date.getTime()) / DAY);
  if (days < 7) return days === 1 ? 'Se desconectó ayer' : `Se desconectó hace ${days} días`;
  return `Se desconectó el ${date.toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
}

/** "ahora", "hace 5 min", "ayer"... */
export function ago(value: string, now = Date.now()) {
  const date = new Date(value);
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 24 * 60) return `hace ${Math.floor(minutes / 60)} h`;
  const days = Math.floor((now - date.getTime()) / DAY);
  if (days < 7) return days === 1 ? 'ayer' : `hace ${days} días`;
  return date.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

/** Días que faltan para una fecha, contando el que está empezado. 0 si ya pasó */
export function daysUntil(value: string | null | undefined, now = Date.now()) {
  return value ? Math.max(0, Math.ceil((Date.parse(value) - now) / DAY)) : 0;
}
