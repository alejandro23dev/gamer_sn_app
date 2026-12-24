// Chats que el jugador ha quitado de su lista. Solo se esconden en este teléfono: no se borra ningún mensaje ni se
// entera nadie. Se recuerda cuál era el último mensaje: en cuanto hay otro (o algo sin leer), el chat vuelve a salir.
import { getChats, getOutbox, markChatRead, readCache, writeCache } from './local';
import { dismissFrom } from './notifications';
import { overlayChats } from './overlay';

// Se guarda aparte de la cuenta: cerrar sesión no lo borra
const key = (owner: string) => `hidden-chats:${owner}`;

/** De cada amigo, el último mensaje que tenía el chat al quitarlo */
type Hidden = Record<string, string>;
const readHidden = (owner: string) => readCache<Hidden>('device', key(owner)) ?? {};

/** Los chats de la lista, con lo que aún no ha salido y sin los que se han quitado */
export function visibleChats(owner: string) {
  const hidden = readHidden(owner);
  return overlayChats(owner, getChats(owner), getOutbox(owner))
    .filter((c) => c.unread > 0 || hidden[c.partner] !== c.last.key);
}

/** Quita un chat de la lista. `last`: el último mensaje que se veía; si mientras tanto ha llegado otro, se queda */
export function hideChat(owner: string, partner: string, last: string) {
  if (visibleChats(owner).find((c) => c.partner === partner)?.last.key !== last) return;
  // solo en el teléfono: al otro no le sale como leído
  markChatRead(owner, partner);
  dismissFrom(partner, 'message');
  writeCache('device', key(owner), { ...readHidden(owner), [partner]: last });
}
