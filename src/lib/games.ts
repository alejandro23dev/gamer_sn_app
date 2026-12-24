// Catálogo de juegos (tabla games, db.sql): su descarga y las llamadas para jugar e invitar
import { unwrap } from './api';
import { lang, tr } from './i18n';
import { writeCache } from './local';
import { supabase } from './supabase';
import type { Game } from './types';

/** Dónde se guarda el catálogo en el teléfono */
export const CATALOG = 'game-catalog';

export const listGames = async () =>
  unwrap(await supabase.from('games').select('*').order('title')) as Game[];

/** Aparte de pull(): si falla, la app sigue con el catálogo que ya tenga guardado */
export async function pullGames(owner: string) {
  try {
    writeCache(owner, CATALOG, await listGames());
  } catch (e) {
    console.log('Juegos:', (e as { message?: string }).message);
  }
}

/** El servidor comprueba que sois amigos, que juegas a ese juego y los límites de envío */
export const inviteToGame = async (friend: string, game: string) =>
  unwrap(await supabase.rpc('invite_to_game', { p_friend: friend, p_game: game }));

/** La descripción en inglés, si la tiene; si falta, se muestra la española */
export const gameDescription = (game: Game) => (lang === 'en' && game.description_en) || game.description;

const PLAY_MODES = {
  solo: tr('Un jugador'), coop: tr('Cooperativo'), both: tr('Solo y cooperativo'), versus: tr('Competitivo'),
};

/** «Competitivo · Crossplay». Vacío si no se sabe el modo ni si tiene crossplay */
export function gameModes(game: Game) {
  const mode = game.play_mode && PLAY_MODES[game.play_mode];
  if (!mode && game.crossplay == null) return '';
  const crossplay = game.crossplay == null ? tr('Crossplay sin confirmar') : game.crossplay ? 'Crossplay' : tr('Sin crossplay');
  return [mode, crossplay].filter(Boolean).join(' · ');
}
