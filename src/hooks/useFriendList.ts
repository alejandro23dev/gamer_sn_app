import { usePinnedFriends } from './usePinnedFriends';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';

/** Tus amigos: primero los anclados y, detrás, los que están en línea */
export function useFriendList() {
  const me = useAuth().session?.user.id;
  const { friendships, people } = useAppData();
  const { sortFriends } = usePinnedFriends();
  return sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? []));
}
