// Invitar a un amigo a una sala, desde su pantalla
import { Check, Send, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { PlayerRow } from './PlayerRow';
import { Sheet } from './Sheet';
import { Empty, ErrorNote, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { usePinnedFriends } from '@/hooks/usePinnedFriends';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { inviteToRoom } from '@/lib/rooms';
import { checkSessionError } from '@/lib/session';
import type { Player, RoomDetail } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function InviteSheet({ room, visible, onClose }: { room: RoomDetail; visible: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const { friendships, people, refresh } = useAppData();
  const online = useOnline();
  const me = session!.user.id;
  const [sending, setSending] = useState<string | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const { sortFriends } = usePinnedFriends();
  const inside = new Set(room.people.map((p) => p.id));
  const friends: Player[] = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? [])
    .filter((p) => !inside.has(p.id)));

  async function invite(friend: Player) {
    if (!online) return setError(OFFLINE_ERROR);
    setSending(friend.id);
    setError(null);
    try {
      // El servidor comprueba que sois amigos, que puedes invitar a esta sala y los límites de envío
      await inviteToRoom(friend.id, room.id);
      setInvited((previous) => new Set(previous).add(friend.id));
      refresh(); // la invitación llega como mensaje: se descarga para verla en el chat
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setSending(null);
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={tr('Invitar a un amigo')}>
      <Text className="px-5 pb-2 text-sm text-slate-400">
        {tr('Le llegará un mensaje para entrar en')} <Text className="font-bold text-slate-200">{room.title}</Text>.
      </Text>
      <ErrorNote message={error} />
      {friends.length ? (
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>
          {friends.map((friend, i) => {
            const done = invited.has(friend.id);
            return (
              <PlayerRow key={friend.id} player={friend} index={i}
                right={
                  <Pressy label={tr('Invitar a {name}', { name: friend.alias })} disabled={done || sending !== null}
                    onPress={() => invite(friend)}
                    className={`h-10 flex-row items-center gap-1.5 rounded-full px-4 ${done ? 'bg-emerald-600/30' : 'bg-indigo-500'}`}>
                    {done ? <Check size={16} color="#6ee7b7" /> : <Send size={16} color="#fff" />}
                    <View>
                      <Text className={`text-sm font-bold ${done ? 'text-emerald-200' : 'text-white'}`}>
                        {done ? tr('Enviada') : sending === friend.id ? tr('Enviando…') : tr('Invitar')}
                      </Text>
                    </View>
                  </Pressy>
                } />
            );
          })}
        </ScrollView>
      ) : (
        <Empty icon={Users} text={tr('No tienes amigos fuera de esta sala a los que invitar.')} />
      )}
    </Sheet>
  );
}
