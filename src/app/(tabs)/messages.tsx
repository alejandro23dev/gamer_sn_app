import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { router, useFocusEffect } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useCallback, useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { DeletedMessage } from '@/components/DeletedMessage';
import { PinButton } from '@/components/PinButton';
import { PlayerRow } from '@/components/PlayerRow';
import { useOfferPush } from '@/components/PushSetting';
import { RowsSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Header, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { usePinnedChats } from '@/hooks/usePinnedFriends';
import { clock } from '@/lib/dates';
import { getChats, getOutbox } from '@/lib/local';
import { MAX_PINNED } from '@/lib/pins';
import { overlayChats } from '@/lib/overlay';
import { tr } from '@/lib/i18n';
import { localizeContent } from '@/lib/serverText';

export default function Messages() {
  const { session } = useAuth();
  const { people, ready, syncError, refresh } = useAppData();
  const tabSpace = useTabSpace();
  const me = session!.user.id;
  // La lista se calcula con los mensajes guardados en el teléfono
  const saved = useLocal(() => overlayChats(me, getChats(me), getOutbox(me)), me);
  // las ancladas primero; el resto, de la más reciente a la más antigua
  const { pinned, isPinned, toggle, prune, sortChats } = usePinnedChats();
  // con todos los sitios ocupados, solo los anclados conservan la chincheta (para soltarlos)
  const pinsFull = pinned.length >= MAX_PINNED;
  const chats = sortChats(saved);
  const pinnedChats = chats.filter((c) => isPinned(c.partner));
  const otherChats = chats.filter((c) => !isPinned(c.partner));
  // una conversación anclada que desaparece (p. ej. ya no sois amigos) deja libre su sitio
  const partners = ready ? saved.map((c) => c.partner).join(',') : null;
  useEffect(() => {
    if (partners !== null) prune(partners ? partners.split(',') : []);
  }, [partners, prune]);
  useFocusEffect(useCallback(() => void refresh(), [refresh]));
  useOfferPush();

  const row = (c: (typeof chats)[number], i: number) => {
    const player = people.get(c.partner);
    return player ? (
      <PlayerRow key={c.partner} player={player} index={i}
        preview={c.last.deleted ? (
          <DeletedMessage mine={c.last.mine} />
        ) : (
          <Text className="text-xs text-slate-400" numberOfLines={1}>
            {c.last.mine ? tr('Tú: ') : ''}{localizeContent(c.last.content)}
          </Text>
        )}
        onPress={() => router.push(`/chat/${c.partner}`)}
        right={(
          // la chincheta (pequeña) arriba a la derecha y, abajo, los no leídos y la hora del último mensaje
          <View className="items-end justify-between self-stretch">
            {(!pinsFull || isPinned(c.partner)) ? (
              <PinButton small kind="chats" pinned={isPinned(c.partner)} name={player.alias} toggle={() => toggle(c.partner)} />
            ) : (
              <View className="h-7" />
            )}
            <View className="flex-row items-center gap-1.5">
              {c.unread > 0 && (
                <View className="min-w-5 items-center rounded-full bg-violet-500 px-1.5 py-px">
                  <Text className="text-[11px] font-bold text-white">{c.unread}</Text>
                </View>
              )}
              <Text className="text-[11px] text-slate-500">{clock(c.last.at)}</Text>
            </View>
          </View>
        )} />
    ) : null;
  };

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
        {pinnedChats.length > 0 && <Section title={tr('Anclados')} note={pinsFull ? tr('Máx. {n}', { n: MAX_PINNED }) : undefined} />}
        {pinnedChats.map((c, i) => row(c, i))}
        {pinnedChats.length > 0 && otherChats.length > 0 && <Section title={tr('Otras conversaciones')} />}
        {otherChats.map((c, i) => row(c, i))}
      </ScrollView>
    </Background>
    </TabScene>
  );
}
