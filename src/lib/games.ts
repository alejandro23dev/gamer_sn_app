// Catálogo de juegos (tabla games, db.sql): su descarga, sus portadas y las llamadas para jugar e invitar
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

// Las filas de la pestaña Juegos, en este orden. Agrupan géneros parecidos para que no queden filas de un solo juego;
// gana la primera que coincida con el género de la base de datos
const CATEGORIES: [title: string, genre: RegExp][] = [
  [tr('Battle royale'), /battle royale/i],
  [tr('Shooters'), /shooter/i],
  [tr('RPG'), /rpg/i],
  [tr('Aventura y mundo abierto'), /aventura|mundo abierto/i],
  [tr('Acción y lucha'), /acción|lucha|metroidvania|roguelike/i],
  [tr('Terror'), /terror/i],
  [tr('Deportes y carreras'), /deportes|carreras/i],
  [tr('Supervivencia'), /supervivencia/i],
  [tr('Construcción y simulación'), /sandbox|simulación/i],
  [tr('MOBA y estrategia'), /moba|estrategia/i],
  [tr('Fiesta'), /fiesta/i],
  [tr('Otros juegos'), /(?:)/], // los géneros que no estén arriba
];

/** El nombre de su categoría, ya en el idioma de la app */
export const categoryOf = (genre: string) => CATEGORIES.find(([, pattern]) => pattern.test(genre))![0];

/** Reparte los juegos en sus categorías, sin las que se quedan vacías. Dentro de cada una respeta el orden recibido */
export const byCategory = (games: Game[]) => CATEGORIES
  .map(([title]) => ({ title, games: games.filter((g) => categoryOf(g.genre) === title) }))
  .filter((c) => c.games.length > 0);

// Ilustraciones propias, una por tipo de juego. Por el género tal como está en la base de datos: gana la primera que
// coincida, así que las más concretas van antes
const COVERS: [genre: RegExp, cover: number][] = [
  [/rpg de acción/i, require('../../assets/games/rpg-accion.webp')],
  [/rpg/i, require('../../assets/games/rpg.webp')],
  [/terror/i, require('../../assets/games/terror.webp')],
  [/battle royale/i, require('../../assets/games/battle-royale.webp')],
  [/shooter táctico/i, require('../../assets/games/shooter-tactico.webp')],
  [/shooter de extracción/i, require('../../assets/games/shooter-extraccion.webp')],
  [/shooter cooperativo/i, require('../../assets/games/shooter-cooperativo.webp')],
  [/shooter de héroes/i, require('../../assets/games/shooter-heroes.webp')],
  [/shooter/i, require('../../assets/games/shooter.webp')],
  [/moba|estrategia/i, require('../../assets/games/moba.webp')],
  [/deportes/i, require('../../assets/games/deportes.webp')],
  [/carreras/i, require('../../assets/games/carreras.webp')],
  [/lucha/i, require('../../assets/games/lucha.webp')],
  [/supervivencia/i, require('../../assets/games/supervivencia.webp')],
  [/sandbox/i, require('../../assets/games/sandbox.webp')],
  [/simulación/i, require('../../assets/games/simulacion.webp')],
  [/fiesta/i, require('../../assets/games/fiesta.webp')],
  [/mundo abierto/i, require('../../assets/games/mundo-abierto.webp')],
  [/aventura/i, require('../../assets/games/aventura.webp')],
  [/metroidvania/i, require('../../assets/games/metroidvania.webp')],
  [/roguelike/i, require('../../assets/games/roguelike.webp')],
  [/acción/i, require('../../assets/games/accion.webp')],
];
const OTHER: number = require('../../assets/games/otros.webp');

/** La portada que le toca a un género; los que no conoce llevan una neutra */
export const coverOf = (genre: string) => COVERS.find(([pattern]) => pattern.test(genre))?.[1] ?? OTHER;
