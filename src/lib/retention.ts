// Los mensajes y las notificaciones caducan. El servidor los borra una vez al día (db.sql);
// aquí se borra la copia del teléfono, que no se entera de lo que desaparece allí.
import { purgeMessages, readCache, writeCache } from './local';
import type { AppNotification } from './types';

/** El mismo plazo que purge_old_content en db.sql */
export const RETENTION_DAYS = 90;

export function purgeOld(owner: string) {
  const before = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  purgeMessages(owner, before);
  const saved = readCache<AppNotification[]>(owner, 'notifications');
  if (saved) writeCache(owner, 'notifications', saved.filter((n) => Date.parse(n.created_at) >= before));
}
