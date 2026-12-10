// Las 25 últimas notificaciones. Salen de la copia del teléfono: se ven también sin conexión.
import { router, useFocusEffect, type Href } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { RowsSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { ago } from '@/lib/dates';
import { markSeen, seenUntil } from '@/lib/inbox';
import type { AppNotification } from '@/lib/types';

/** Adónde lleva tocar cada una */
const target = ({ type, from }: AppNotification) =>
  (type === 'message' || type === 'friend_accept' ? `/chat/${from.id}` : `/player/${from.id}`) as Href;

export default function Notifications() {
  const me = useAuth().session!.user.id;
  const { notifications, ready, syncError, refresh } = useAppData();
  const tabSpace = useTabSpace();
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

  return (
    <TabScene name="notifications">
      <Background tint="#12304a">
        <Header title="Notificaciones" />
        <ErrorNote message={syncError} />
        <ScrollView contentContainerStyle={{ paddingBottom: tabSpace }}>
          {!ready && !notifications.length && !syncError && <RowsSkeleton count={7} />}
          {ready && !notifications.length && (
            <Empty icon={Bell} text="Aún no tienes notificaciones. Aquí verás mensajes, solicitudes y cuándo juegan tus amigos." />
          )}
          {notifications.map((n) => (
            <Pressy key={n.id} label={`${n.title}. ${n.body}`} onPress={() => router.push(target(n))}>
              <View className={`mx-5 mb-2 flex-row items-center gap-3 rounded-2xl border p-3 ${
                Date.parse(n.created_at) > before ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-white/5 bg-white/5'}`}>
                <Avatar icon={n.from.avatar_icon} color={n.from.avatar_color} size={44} player={n.from} />
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-base font-bold text-white" numberOfLines={1}>{n.title}</Text>
                    <Text className="text-xs text-slate-500">{ago(n.created_at)}</Text>
                  </View>
                  <Text className="text-sm leading-5 text-slate-300" numberOfLines={2}>{n.body}</Text>
                </View>
              </View>
            </Pressy>
          ))}
        </ScrollView>
      </Background>
    </TabScene>
  );
}
