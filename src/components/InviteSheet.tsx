// Invitar a un amigo a jugar, desde la pantalla del juego al que se está jugando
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
import { unwrap } from '@/lib/api';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { Game, Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function InviteSheet({ game, visible, onClose }: { game: Game; visible: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const { friendships, people, refresh } = useAppData();
  const online = useOnline();
  const me = session!.user.id;
  const [sending, setSending] = useState<string | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const { sortFriends } = usePinnedFriends();
  const friends: Player[] = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? []));

  async function invite(friend: Player) {
    if (!online) return setError(OFFLINE_ERROR);
    setSending(friend.id);
    setError(null);
    try {
      // El servidor comprueba que sois amigos, que juegas a este juego y los límites de envío
      unwrap(await supabase.rpc('invite_to_game', { p_friend: friend.id, p_game: game.id }));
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
        {tr('Le llegará un mensaje para jugar contigo a')} <Text className="font-bold text-slate-200">{game.title}</Text>.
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
        <Empty icon={Users} text={tr('Aún no tienes amigos a los que invitar. Añádelos desde Social.')} />
      )}
    </Sheet>
  );
}
