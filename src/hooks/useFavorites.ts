import { useAuth } from '@/context/Auth';
import { setPending } from '@/lib/local';

export type FavoriteKind = 'rooms' | 'games';

// la columna del perfil y el nombre del cambio en sync_profile (db.sql)
const SOURCE = {
  rooms: { column: 'favorite_rooms', field: 'favorites' },
  games: { column: 'favorite_games', field: 'favorite_games' },
} as const;

/** Salas o juegos favoritos del jugador. Funciona sin conexión: se suben cuando vuelva */
export function useFavorites(kind: FavoriteKind = 'rooms') {
  const { session, profile, refreshProfile } = useAuth();
  const { column, field } = SOURCE[kind];
  const ids = profile?.[column] ?? [];
  const isFavorite = (id: string) => ids.includes(id);

  return {
    /** en el orden en que se marcaron */
    ids,
    isFavorite,
    count: ids.length,
    /** para ordenar cualquier lista: los favoritos primero */
    byFavorite: (a: { id: string }, b: { id: string }) => Number(isFavorite(b.id)) - Number(isFavorite(a.id)),
    toggle(id: string) {
      const next = isFavorite(id) ? ids.filter((other) => other !== id) : [...ids, id];
      setPending(session!.user.id, field, next.join(','));
      refreshProfile();
    },
  };
}
