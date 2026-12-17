import { locale, tr } from './i18n';
// Fechas tal como se muestran
const DAY = 86400000;

/** "Visto hace 5 min", "Visto ayer"... */
export function lastSeen(value: string, now = Date.now()) {
  const date = new Date(value);
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return tr('Se desconectó hace un momento');
  if (minutes < 60) return tr('Se desconectó hace {n} min', { n: minutes });
  if (minutes < 24 * 60) return tr('Se desconectó hace {n} h', { n: Math.floor(minutes / 60) });
  const days = Math.floor((now - date.getTime()) / DAY);
  if (days < 7) return days === 1 ? tr('Se desconectó ayer') : tr('Se desconectó hace {n} días', { n: days });
  return tr('Se desconectó el {date}', { date: date.toLocaleDateString(locale, { day: 'numeric', month: 'short' }) });
}

/** "ahora", "hace 5 min", "ayer"... */
export function ago(value: string, now = Date.now()) {
  const date = new Date(value);
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return tr('ahora');
  if (minutes < 60) return tr('hace {n} min', { n: minutes });
  if (minutes < 24 * 60) return tr('hace {n} h', { n: Math.floor(minutes / 60) });
  const days = Math.floor((now - date.getTime()) / DAY);
  if (days < 7) return days === 1 ? tr('ayer') : tr('hace {n} días', { n: days });
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

/** La hora de un mensaje en formato de 12 horas: «3:05 PM» */
export function clock(value: string | number) {
  const date = new Date(value);
  const hours = date.getHours();
  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** Días que faltan para una fecha, contando el que está empezado. 0 si ya pasó */
export function daysUntil(value: string | null | undefined, now = Date.now()) {
  return value ? Math.max(0, Math.ceil((Date.parse(value) - now) / DAY)) : 0;
}
