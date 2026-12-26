// Para quién han llegado ya las primeras publicaciones: los clips, que es lo que se abre, o el muro (useFeed.ts). Lo que no corre prisa, como los anuncios, espera a
// esto para no quitarle la conexión a lo primero que ve el jugador.
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let owner: string | null = null;

export function announceFirstPosts(user: string) {
  owner = user;
  listeners.forEach((listener) => listener());
}

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useFirstPosts = (user: string | null) => useSyncExternalStore(listen, () => !!user && owner === user, () => false);
