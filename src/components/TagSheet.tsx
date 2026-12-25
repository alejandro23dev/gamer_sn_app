// Elegir al amigo que sale etiquetado en la publicación que se está escribiendo
import { Users } from 'lucide-react-native';
import { FlatList } from 'react-native';

import { PlayerRow } from './PlayerRow';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Empty } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { usePinnedFriends } from '@/hooks/usePinnedFriends';
import { tr } from '@/lib/i18n';
import type { Player } from '@/lib/types';

export function TagSheet({ onPick, onClose }: { onPick: (friend: Player) => void; onClose: () => void }) {
  const me = useAuth().session?.user.id;
  const { friendships, people } = useAppData();
  const { sortFriends } = usePinnedFriends();
  const friends = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? []));
  return (
    <Sheet visible title={tr('Etiquetar a un amigo')} onClose={onClose}>
      {friends.length ? (
        <>
          <Text className="px-5 pb-3 text-sm text-slate-400">{tr('Saldrá contigo en la publicación y le llegará un aviso.')}</Text>
          <FlatList data={friends} keyExtractor={(friend) => friend.id} showsVerticalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }}
            renderItem={({ item, index }) => <PlayerRow player={item} index={index} onPress={() => { onPick(item); onClose(); }} />} />
        </>
      ) : (
        <Empty icon={Users} text={tr('Aún no tienes amigos a quienes etiquetar.')} />
      )}
    </Sheet>
  );
}
