// Recorrido de bienvenida: dónde está lo que señala y por qué paso va. La barra de pestañas registra sus botones
// (`tab-<pantalla>`) y cada pantalla con pestañas dentro, su fila (`tabs-<pantalla>`); dirige components/Tour.tsx.
import { useEffect, type ComponentRef, type Dispatch, type SetStateAction } from 'react';
import type { View } from 'react-native';

import { readCache, writeCache } from './local';

// --- botones señalados ---
export const tourTargets = new Map<string, ComponentRef<typeof View>>();
const refs = new Map<string, (node: ComponentRef<typeof View> | null) => void>();

/** Un ref estable por nombre, para no volver a registrar el elemento en cada repintado */
export function tourRef(name: string) {
  let ref = refs.get(name);
  if (!ref) {
    ref = (node) => {
      if (node) tourTargets.set(name, node);
      else tourTargets.delete(name);
    };
    refs.set(name, ref);
  }
  return ref;
}

// --- pestañas de dentro de una pantalla: el recorrido las va abriendo mientras las explica ---
type InnerTabs = {
  select: (tab: string) => void;
  /** si la fila queda más abajo, subirla a la vista; con `false`, dejar la pantalla como estaba */
  reveal?: (on: boolean) => void;
};
export const tourTabs = new Map<string, InnerTabs>();

/** Deja que el recorrido cambie la pestaña de esta pantalla. Las dos funciones deben ser estables */
export function useTourTabs<T extends string>(name: string, select: Dispatch<SetStateAction<T>>, reveal?: (on: boolean) => void) {
  useEffect(() => {
    tourTabs.set(name, { select: select as (tab: string) => void, reveal });
    return () => {
      tourTabs.delete(name);
    };
  }, [name, select, reveal]);
}

// --- progreso ---
// Se guarda aparte de la cuenta: cerrar sesión no lo borra, así que no se repite
export type TourProgress = number | 'done';
export const readTour = (userId: string) => readCache<TourProgress>('device', `tour:${userId}`);
export const saveTour = (userId: string, progress: TourProgress) => writeCache('device', `tour:${userId}`, progress);
