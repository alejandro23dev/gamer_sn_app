// La invitación a una sala es un mensaje del servidor (invite_to_room, db.sql):
//   «¡Te invito a la sala «Noches de rol»!»
//   «playersapp://room/<id de la sala>»      ← enlace directo
// El chat la dibuja como una tarjeta con un botón que abre la sala.

/** Esquema de la app (app.json): expo-router abre playersapp://room/<id> en la pantalla de la sala */
export const APP_SCHEME = 'playersapp';

const INVITE = /^¡Te invito a la sala «(.+)»!\n\S+:\/\/room\/([0-9a-f-]{36})$/i;

/** Nombre e id de la sala de una invitación; null si el mensaje no es una invitación */
export function parseInvite(content: string): { title: string; roomId: string } | null {
  const found = INVITE.exec(content);
  return found ? { title: found[1], roomId: found[2].toLowerCase() } : null;
}
