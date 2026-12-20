import { usePinnedFriends } from './usePinnedFriends';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';

/** Los amigos que están jugando ahora, con los anclados primero. Sale de la copia local: se actualiza sola */
export function useFriendsPlaying() {
  const { session } = useAuth();
  const { friendships, people, gameById } = useAppData();
  const { sortFriends } = usePinnedFriends();
  const me = session?.user.id;
  return sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? [])
    .filter((p) => !!p.current_game_id && gameById.has(p.current_game_id)));
}
