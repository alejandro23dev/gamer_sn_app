import { useAuth } from '@/context/Auth';
import { setPending } from '@/lib/local';
import type { Game } from '@/lib/types';

/** Juegos favoritos del jugador. Funciona sin conexión: se suben cuando vuelva */
export function useFavorites() {
  const { session, profile, refreshProfile } = useAuth();
  const ids = profile?.favorite_games ?? [];
  const isFavorite = (id: string) => ids.includes(id);

  return {
    isFavorite,
    count: ids.length,
    /** para ordenar cualquier lista de juegos: los favoritos primero */
    byFavorite: (a: Game, b: Game) => Number(isFavorite(b.id)) - Number(isFavorite(a.id)),
    toggle(id: string) {
      const next = isFavorite(id) ? ids.filter((other) => other !== id) : [...ids, id];
      setPending(session!.user.id, 'favorites', next.join(','));
      refreshProfile();
    },
  };
}
