// Las 25 últimas notificaciones; se abre desde la campana de Inicio. Salen de la copia del teléfono: se ven también sin conexión.
import { router, useFocusEffect, type Href } from 'expo-router';
import { Bell, Headphones, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { DeletedMessage } from '@/components/DeletedMessage';
import { showDialog } from '@/components/Dialog';
import { RowsSkeleton } from '@/components/Skeleton';
import { PushSetting } from '@/components/PushSetting';
import { SoundSetting } from '@/components/SoundSetting';
import { Text } from '@/components/Text';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { ago } from '@/lib/dates';
import { EVENTS_HOME } from '@/lib/events';
import { markSeen, seenUntil, type Deletion } from '@/lib/inbox';
import { deleteNotifications } from '@/lib/sync';
import type { AppNotification } from '@/lib/types';
import { tr } from '@/lib/i18n';
import { isDeletedContent, localizeNotification } from '@/lib/serverText';

/** Adónde lleva tocar cada una */
const target = ({ type, from, room, event, post }: AppNotification, playing?: string | null) =>
  (type === 'pro_gift' ? '/settings/subscription'
    : type === 'room_message' ? `/room-chat/${room}`
    : type === 'event_cancel' ? EVENTS_HOME
    : type === 'post_like' || type === 'post_tag' || type === 'comment_mention' ? `/post/${post}`
    : type.startsWith('event_') ? `/event/${event}`
    // si ese amigo sigue jugando, a su juego; si ya lo dejó, a su perfil
    : type === 'friend_playing' && playing ? `/game/${playing}`
    : type === 'message' || type === 'friend_accept' ? `/chat/${from.id}` : `/player/${from.id}`) as Href;

export default function Notifications() {
  const me = useAuth().session!.user.id;
  const { notifications, people, ready, syncError, refresh } = useAppData();
  const insets = useSafeAreaInsets();
  const newest = notifications[0]?.created_at;
  // lo que era nuevo al entrar sigue resaltado mientras se está mirando
  const [before, setBefore] = useState(Infinity);

  useFocusEffect(useCallback(() => void refresh(), [refresh]));
  useFocusEffect(
    useCallback(() => {
      setBefore(seenUntil(me));
      if (newest) markSeen(me, newest);
    }, [me, newest]),
  );

  async function remove(title: string, message: string, from: string, deletion: Deletion) {
    const accepted = await showDialog({
      title, message, confirmText: tr('Eliminar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (accepted) deleteNotifications(me, from, deletion).then(refresh);
  }

  return (
    <Background tint="#12304a">
      <Header title={tr('Notificaciones')} back right={newest ? (
        <Pressy label={tr('Eliminar todas las notificaciones')} className="h-10 w-10 items-center justify-center rounded-full bg-white/10"
          onPress={() => remove(tr('¿Eliminar todas?'), tr('Se borrarán todas tus notificaciones.'), '', { createdAt: newest })}>
          <Trash2 size={19} color="#fff" />
        </Pressy>
      ) : null} />
      <ErrorNote message={syncError} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        <PushSetting />
        <SoundSetting />
        {!ready && !notifications.length && !syncError && <RowsSkeleton count={7} />}
        {ready && !notifications.length && (
          <Empty icon={Bell} text={tr('Aún no tienes notificaciones. Aquí verás mensajes, solicitudes, eventos, Me gusta y cuándo juegan tus amigos.')} />
        )}
        {notifications.map(localizeNotification).map((n) => (
          <Pressy key={n.id} label={`${n.title}. ${n.body}`} onPress={() => router.push(target(n, people.get(n.from.id)?.current_game_id))}
            onLongPress={() => remove(tr('¿Eliminar notificación?'), `${n.title}: ${n.body}`, n.from.id,
              { id: n.id, createdAt: n.created_at })}>
            <View className={`mx-5 mb-2 flex-row items-center gap-3 rounded-2xl border p-3 ${
              Date.parse(n.created_at) > before ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-white/5 bg-white/5'}`}>
              {n.type === 'pro_gift' ? (
                // lo regala el desarrollador de la app, no otro jugador
                <View className="h-11 w-11 items-center justify-center rounded-full bg-amber-400/20">
                  <Headphones size={22} color="#fbbf24" />
                </View>
              ) : (
                <Avatar icon={n.from.avatar_icon} color={n.from.avatar_color} size={44} online={!!people.get(n.from.id)?.is_online} player={n.from} />
              )}
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-base font-bold text-white" numberOfLines={1}>{n.title}</Text>
                  <Text className="text-xs text-slate-500">{ago(n.created_at)}</Text>
                </View>
                {(n.type === 'message' || n.type === 'room_message') && isDeletedContent(n.body) ? (
                  <DeletedMessage mine={false} size={15} textClassName="text-sm leading-5 text-slate-300" />
                ) : (
                  <Text className="text-sm leading-5 text-slate-300" numberOfLines={2}>{n.body}</Text>
                )}
              </View>
            </View>
          </Pressy>
        ))}
      </ScrollView>
    </Background>
  );
}
