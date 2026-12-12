// Recorrido de bienvenida: dónde está cada icono que señala y por qué paso va.
// La barra de pestañas registra sus botones; dirige components/Tour.tsx.
import type { ComponentRef } from 'react';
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

// --- progreso ---
// Se guarda aparte de la cuenta: cerrar sesión no lo borra, así que no se repite
export type TourProgress = number | 'done';
export const readTour = (userId: string) => readCache<TourProgress>('device', `tour:${userId}`);
export const saveTour = (userId: string, progress: TourProgress) => writeCache('device', `tour:${userId}`, progress);
