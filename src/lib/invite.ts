// La invitación a jugar es un mensaje del servidor (invite_to_game, db.sql):
//   «¡Te invito a jugar a Elden Ring!»
//   «playersapp://game/<id del juego>»      ← enlace directo; las invitaciones antiguas no lo llevan
// El chat la dibuja como una tarjeta con la portada y un botón que abre el juego.
import type { Game } from './types';

/** Esquema de la app (app.json): expo-router abre playersapp://game/<id> en la pantalla del juego */
export const APP_SCHEME = 'playersapp';

// las invitaciones antiguas empiezan con 🎮
const INVITE = /^(?:🎮 )?¡Te invito a jugar a (.+)!(?:\n\S+:\/\/game\/([0-9a-f-]{36}))?$/i;

/** El enlace directo a un juego */
export const gameLink = (gameId: string) => `${APP_SCHEME}://game/${gameId}`;

/** Título e id del juego de una invitación; null si el mensaje no es una invitación */
export function parseInvite(content: string): { title: string; gameId: string | null } | null {
  const found = INVITE.exec(content);
  return found ? { title: found[1], gameId: found[2]?.toLowerCase() ?? null } : null;
}

/** El juego invitado: por su id y, en las invitaciones antiguas (sin enlace), por su título */
export function inviteGame(invite: { title: string; gameId: string | null }, games: Game[], gameById: Map<string, Game>) {
  if (invite.gameId) return gameById.get(invite.gameId);
  return games.find((g) => g.title === invite.title);
}
