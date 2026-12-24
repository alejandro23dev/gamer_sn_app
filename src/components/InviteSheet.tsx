// Invitar a un amigo a una sala o a jugar, desde la pantalla de la sala o del juego
import { Check, Send, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { PlayerRow } from './PlayerRow';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Empty, ErrorNote, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { usePinnedFriends } from '@/hooks/usePinnedFriends';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { checkSessionError } from '@/lib/session';
import type { Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function InviteSheet({ visible, onClose, intro, name, empty, exclude = [], send, title, action, doing }: {
  visible: boolean;
  onClose: () => void;
  /** lo que va a recibir, seguido del nombre de la sala o del juego */
  intro: string;
  name: string;
  /** si no hay a quién invitar */
  empty: string;
  /** los que no salen en la lista */
  exclude?: string[];
  /** el servidor comprueba que sois amigos, que puedes invitar y los límites de envío */
  send: (friend: string) => Promise<void>;
  /** por defecto, «Invitar a un amigo» con el botón «Invitar» */
  title?: string;
  action?: string;
  doing?: string;
}) {
  const { session } = useAuth();
  const { friendships, people } = useAppData();
  const online = useOnline();
  const me = session!.user.id;
  const [sending, setSending] = useState<string | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const { sortFriends } = usePinnedFriends();
  const friends: Player[] = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? [])
    .filter((p) => !exclude.includes(p.id)));

  async function invite(friend: Player) {
    if (!online) return setError(OFFLINE_ERROR);
    setSending(friend.id);
    setError(null);
    try {
      await send(friend.id);
      setInvited((previous) => new Set(previous).add(friend.id));
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setSending(null);
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? tr('Invitar a un amigo')}>
      <Text className="px-5 pb-2 text-sm text-slate-400">
        {intro} <Text className="font-bold text-slate-200">{name}</Text>.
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
                        {done ? tr('Enviada') : sending === friend.id ? (doing ?? tr('Enviando…')) : (action ?? tr('Invitar'))}
                      </Text>
                    </View>
                  </Pressy>
                } />
            );
          })}
        </ScrollView>
      ) : (
        <Empty icon={Users} text={empty} />
      )}
    </Sheet>
  );
}
