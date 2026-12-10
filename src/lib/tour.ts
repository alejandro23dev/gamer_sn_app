// Recorrido de bienvenida: dónde está cada cosa que señala, en qué vista debe estar cada
// pantalla y por qué paso va. Las pantallas solo registran sus elementos; dirige components/Tour.tsx.
import { useSyncExternalStore, type ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

import { readCache, writeCache } from './local';

// --- elementos señalados y listas que hay que desplazar ---
export const tourTargets = new Map<string, ComponentRef<typeof View>>();
export const tourScrollers = new Map<string, ComponentRef<typeof ScrollView>>();

/** Un ref estable por nombre, para no volver a registrar el elemento en cada repintado */
function registry<T>(store: Map<string, T>) {
  const refs = new Map<string, (node: T | null) => void>();
  return (name: string) => {
    let ref = refs.get(name);
    if (!ref) {
      ref = (node) => {
        if (node) store.set(name, node);
        else store.delete(name);
      };
      refs.set(name, ref);
    }
    return ref;
  };
}

/** <View ref={tourRef('nombre')} collapsable={false}> */
export const tourRef = registry(tourTargets);
/** ref de la lista vertical de una pantalla, por su ruta */
export const tourScroll = registry(tourScrollers);

// --- vista que debe mostrar una pantalla durante un paso (p. ej. su pestaña "Buscar") ---
type TourView = { route: string; view: string } | null;
let current: TourView = null;
const listeners = new Set<() => void>();

export function setTourView(next: TourView) {
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** La vista que pide el recorrido a esta pantalla; sin ella manda lo que elija el jugador */
export function useTourView(route: string) {
  const read = () => (current?.route === route ? current.view : undefined);
  return useSyncExternalStore(subscribe, read, read);
}

// --- progreso ---
// Se guarda aparte de la cuenta: cerrar sesión no lo borra, así que no se repite
export type TourProgress = number | 'done';
export const readTour = (userId: string) => readCache<TourProgress>('device', `tour:${userId}`);
export const saveTour = (userId: string, progress: TourProgress) => writeCache('device', `tour:${userId}`, progress);
