// Quién ocupa la pantalla: las ventanas (diálogos, paneles, el selector de fotos…) y el anuncio nunca se ponen uno encima del
// otro. iOS solo presenta una ventana a la vez: la segunda no se llega a ver y la app se queda esperándola.
import { useLayoutEffect, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let windows = 0;
let ad = false;
let curtain = true; // la app siempre se abre con el arranque delante

const changed = () => listeners.forEach((listener) => listener());

/** Avisa cada vez que se abre o se cierra algo. Devuelve cómo dejar de escuchar */
export function onWindows(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const windowOpen = () => windows > 0;

/** Apunta una ventana. Devuelve cómo borrarla, una sola vez */
export function openWindow() {
  let open = true;
  windows++;
  changed();
  return () => {
    if (!open) return;
    open = false;
    windows--;
    changed();
  };
}

/** Lo mismo para un componente: mientras `visible` */
export function useWindow(visible: boolean) {
  useLayoutEffect(() => (visible ? openWindow() : undefined), [visible]);
}

export function setAdShowing(showing: boolean) {
  ad = showing;
  changed();
}

export const adShowing = () => ad;

/** La propia app lo tapa todo: el arranque, elegir plataforma o el aviso de actualizar. Lo que se reproduce espera a que se quite */
export function useCurtain(down: boolean) {
  useLayoutEffect(() => {
    curtain = down;
    changed();
  }, [down]);
}

export const curtainDown = () => curtain;

/** Hay un anuncio en pantalla: lo que salga solo tiene que esperar a que se vaya */
export const useAdShowing = () => useSyncExternalStore(onWindows, adShowing, () => false);
