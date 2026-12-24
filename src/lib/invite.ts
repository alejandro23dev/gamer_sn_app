// Las invitaciones son mensajes del servidor (invite_to_room e invite_to_game, db.sql):
//   «¡Te invito a la sala «Noches de rol»!»     «¡Te invito a jugar a Elden Ring!»
//   «playersapp://room/<id de la sala>»         «playersapp://game/<id del juego>»     ← enlace directo
// Enviar una publicación a un amigo (share_post) es igual: «Te comparto una publicación de «Ana»» + playersapp://post/<id>
// El chat las dibuja como una tarjeta con un botón que abre la sala, el juego o la publicación.

/** Esquema de la app (app.json): expo-router abre playersapp://room/<id> en la pantalla de la sala */
export const APP_SCHEME = 'playersapp';

const ROOM = /^¡Te invito a la sala «(.+)»!\n\S+:\/\/room\/([0-9a-f-]{36})$/i;
const POST = /^Te comparto una publicación de «(.+)»\n\S+:\/\/post\/([0-9a-f-]{36})$/i;
const GAME = /^¡Te invito a jugar a (.+)!\n\S+:\/\/game\/([0-9a-f-]{36})$/i;

/** A qué invita (o qué publicación se envía; `title` es entonces su autor), con su nombre y su id; null si el mensaje no es una invitación */
export function parseInvite(content: string): { kind: 'room' | 'game' | 'post'; title: string; id: string } | null {
  const room = ROOM.exec(content);
  const game = room ? null : GAME.exec(content);
  const found = room ?? game ?? POST.exec(content);
  return found ? { kind: room ? 'room' : game ? 'game' : 'post', title: found[1], id: found[2].toLowerCase() } : null;
}
