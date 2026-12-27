// Las visualizaciones de los clips: cada jugador cuenta una sola vez en cada video, lo vea en Clips, en el muro o a pantalla completa (usePostVideo.ts
// decide cuándo se ha visto). Se mandan juntas unos segundos después; sin conexión esperan en el teléfono. Quien asegura que no se repitan es
// el servidor (add_views en db.sql): lo apuntado aquí solo evita pedir lo que ya se sabe.
import { AppState } from 'react-native';

import { readCache, writeCache } from './local';
import { sendViews, type ViewCount } from './posts';
import { announceViews } from './postsLive';

const KEY = 'views';
const WAIT = 4000;
/** Las que caben en una petición (add_views en db.sql) */
const BATCH = 100;
/** Las que se recuerdan de cada lista */
const MAX = 500;

type Saved = { waiting: string[]; done: string[] };
const read = (user: string) => readCache<Saved>(user, KEY) ?? { waiting: [], done: [] };

let owner: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | null = null;
/** Cambia al salir de la cuenta: lo que siga en camino ya no se apunta */
let turn = 0;

/** Este jugador ha visto el video de esta publicación */
export function countView(user: string, id: string) {
  owner = user;
  const { waiting, done } = read(user);
  if (done.includes(id)) return;
  if (!waiting.includes(id)) writeCache(user, KEY, { waiting: [...waiting, id].slice(-MAX), done });
  timer ??= setTimeout(() => { flushViews(user); }, WAIT);
}

async function send(user: string) {
  const mine = turn;
  let batch = read(user).waiting.slice(0, BATCH);
  while (batch.length) {
    let counts: ViewCount[];
    try {
      counts = await sendViews(batch);
    } catch {
      return; // siguen apuntadas: salen con la próxima, al volver la conexión o al abrir la app
    }
    if (mine !== turn) return;
    const { waiting, done } = read(user);
    const left = waiting.filter((id) => !batch.includes(id));
    writeCache(user, KEY, { waiting: left, done: [...batch, ...done].slice(0, MAX) });
    announceViews(counts);
    batch = left.slice(0, BATCH);
  }
}

/** Manda ya las que esperan. Nunca hay dos envíos a la vez */
export function flushViews(user: string) {
  owner = user;
  clearTimeout(timer);
  timer = undefined;
  sending ??= send(user).finally(() => { sending = null; });
  return sending;
}

/** Al salir de la cuenta */
export function clearViews() {
  clearTimeout(timer);
  timer = undefined;
  sending = null;
  owner = null;
  turn++;
}

// en segundo plano el teléfono puede parar los relojes o cerrar la app
AppState.addEventListener('change', (state) => {
  if (state === 'background' && owner && timer) flushViews(owner);
});
