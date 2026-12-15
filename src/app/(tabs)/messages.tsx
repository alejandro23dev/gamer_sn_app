import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { router, useFocusEffect } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useCallback } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { PlayerRow } from '@/components/PlayerRow';
import { useOfferPush } from '@/components/PushSetting';
import { RowsSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Header } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { getChats, getOutbox } from '@/lib/local';
import { overlayChats } from '@/lib/overlay';
import { tr } from '@/lib/i18n';
import { localizeContent } from '@/lib/serverText';

export default function Messages() {
  const { session } = useAuth();
  const { people, ready, syncError, refresh } = useAppData();
  const tabSpace = useTabSpace();
  const me = session!.user.id;
  // La lista se calcula con los mensajes guardados en el teléfono
  const chats = useLocal(() => overlayChats(me, getChats(me), getOutbox(me)), me);
  useFocusEffect(useCallback(() => void refresh(), [refresh]));
  useOfferPush();

  return (
    <TabScene name="messages">
    <Background tint="#2a1649">
      <Header title={tr('Mensajes')} />
      <ErrorNote message={syncError} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}>
        {!ready && !chats.length && !syncError && <RowsSkeleton count={7} />}
        {ready && chats.length === 0 && (
          <Empty icon={MessageCircle} text={tr('Sin conversaciones. Abre el perfil de un amigo y escríbele.')} />
        )}
        {chats.map((c, i) => {
          const player = people.get(c.partner);
          return player ? (
            <PlayerRow key={c.partner} player={player} index={i}
              detail={`${c.last.mine ? tr('Tú: ') : ''}${c.last.deleted ? tr('🚫 Mensaje eliminado') : localizeContent(c.last.content)}`}
              onPress={() => router.push(`/chat/${c.partner}`)}
              right={c.unread > 0 ? (
                <View className="min-w-6 items-center rounded-full bg-violet-500 px-2 py-0.5">
                  <Text className="text-xs font-bold text-white">{c.unread}</Text>
                </View>
              ) : null} />
          ) : null;
        })}
      </ScrollView>
    </Background>
    </TabScene>
  );
}
