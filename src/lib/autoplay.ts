// Qué video del muro se reproduce solo: uno cada vez, el que está más a la vista. Las pantallas con publicaciones avisan con
// checkVideos() cuando se mueve su lista; cada video (InlineVideo.tsx) se apunta mientras su pantalla está delante. Los siguientes se van
// cargando antes de llegar a ellos (videoPool.ts).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type RefObject } from 'react';
import { AppState, Dimensions, type View } from 'react-native';

import { MAX_READY, setUpcoming } from './videoPool';
import { adShowing, curtainDown, onWindows, windowOpen } from './windows';

type ViewRef = RefObject<ComponentRef<typeof View> | null>;
type Item = { url: string; view: ViewRef; setActive: (active: boolean) => void };

/** Lo que tapan arriba la cabecera y abajo la barra de pestañas, más o menos */
const TOP = 100;
const BOTTOM = 90;
/** La parte del video (o de la pantalla, si no cabe) que tiene que verse para que arranque. Con más, entre dos verticales no arrancaría ninguno */
const ENOUGH = 0.4;
/** Se mira cuando la lista lleva este rato quieta o, si no para, cada tanto */
const CALM = 80;
const MAX_WAIT = 350;

const items = new Set<Item>();
let current: Item | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let since = 0;

type Place = { y: number; height: number };

/** El que más cerca está del centro entre los que se ven bastante. -1: ninguno */
export function pickVideo(places: Place[], screen: number) {
  const bottom = screen - BOTTOM;
  const middle = (TOP + bottom) / 2;
  let best = -1;
  let distance = Infinity;
  places.forEach(({ y, height }, i) => {
    if (!height) return; // ya no está en la pantalla
    const visible = Math.min(y + height, bottom) - Math.max(y, TOP);
    if (visible < Math.min(height, bottom - TOP) * ENOUGH) return;
    const away = Math.abs(y + height / 2 - middle);
    if (away < distance) {
      best = i;
      distance = away;
    }
  });
  return best;
}

/** Los siguientes a los que se puede llegar: los de debajo y, si no hay bastantes, los de encima. El más cercano primero */
export function nextVideos(places: Place[], best: number, screen: number) {
  const middle = best < 0 ? (TOP + screen - BOTTOM) / 2 : places[best].y + places[best].height / 2;
  const others = places.map(({ y, height }, i) => ({ i, away: height ? y + height / 2 - middle : NaN }))
    .filter(({ i, away }) => i !== best && !Number.isNaN(away));
  const below = others.filter((p) => p.away >= 0).sort((a, b) => a.away - b.away);
  const above = others.filter((p) => p.away < 0).sort((a, b) => b.away - a.away);
  return [...below, ...above].slice(0, MAX_READY).map((p) => p.i);
}

const placeOf = ({ view }: Item) => new Promise<Place>((resolve) => {
  if (!view.current) return resolve({ y: 0, height: 0 });
  view.current.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
});

function activate(next: Item | null) {
  if (next === current) return;
  current?.setActive(false);
  current = next;
  next?.setActive(true);
}

async function check() {
  since = 0;
  const list = [...items];
  const places = await Promise.all(list.map(placeOf));
  const screen = Dimensions.get('window').height;
  const best = pickVideo(places, screen);
  const next = list[best];
  // entre medias se ha podido ir de la pantalla
  activate(next && items.has(next) ? next : null);
  if (items.size) setUpcoming(nextVideos(places, best, screen).map((i) => list[i].url));
}

/** La lista se ha movido o ha cambiado de tamaño: se vuelve a elegir */
export function checkVideos() {
  if (!items.size) return;
  const now = Date.now();
  since ||= now;
  clearTimeout(timer);
  timer = setTimeout(check, Math.max(0, Math.min(CALM, since + MAX_WAIT - now)));
}

/** `active`: le toca reproducirse a este video. `play`: que le toque ya, aunque no sea el que está más a la vista. `enabled`: su pantalla está delante */
export function useAutoplay(view: ViewRef, enabled: boolean, url: string) {
  const [active, setActive] = useState(false);
  const mine = useRef<Item | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const item: Item = { url, view, setActive };
    items.add(item);
    mine.current = item;
    checkVideos();
    return () => {
      items.delete(item);
      mine.current = null;
      if (current === item) current = null;
      setActive(false);
      if (items.size) checkVideos();
      else setUpcoming([]); // no queda ninguno a la vista
    };
  }, [enabled, view, url]);
  const play = useCallback(() => {
    if (mine.current) activate(mine.current);
  }, []);
  return { active, play };
}

// ---------- pausas ----------

const onAppState = (listener: () => void) => {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
};

/** La app está a la vista */
export const useAppActive = () => useSyncExternalStore(onAppState, () => AppState.currentState === 'active', () => true);

/** Hay algo delante: una ventana, un anuncio o el arranque */
export const useCovered = () => useSyncExternalStore(onWindows, () => windowOpen() || adShowing() || curtainDown(), () => false);

// ---------- sonido ----------
// Los videos del muro arrancan sin sonido. Al activarlo en uno, los siguientes también suenan, hasta que se cierre la app.

const soundListeners = new Set<() => void>();
let sound = false;

export function setFeedSound(on: boolean) {
  sound = on;
  soundListeners.forEach((listener) => listener());
}

const onSound = (listener: () => void) => {
  soundListeners.add(listener);
  return () => {
    soundListeners.delete(listener);
  };
};

export const useFeedSound = () => useSyncExternalStore(onSound, () => sound, () => false);
