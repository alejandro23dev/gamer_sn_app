// Eventos: los que organizas y a los que te han invitado, con las invitaciones sin contestar arriba. Los de los demás
// jugadores, solo para PRO (el servidor no se los manda a nadie más); para los otros, esa parte va con candado. Los que ya pasaron
// quedan en el historial, solo para verlos
import { router } from 'expo-router';
import { CalendarDays, History, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { EventCard } from '@/components/EventCard';
import { EventForm } from '@/components/EventForm';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { ProLock } from '@/components/ProLock';
import { RowsSkeleton } from '@/components/Skeleton';
import { Background, Button, Empty, ErrorNote, Header, Pressy, Section, Segmented } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useEventHistory, useEvents } from '@/hooks/useEvents';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { EVENT_PRICE, hasStarted, respondEvent, withStarted, type GameEvent } from '@/lib/events';
import { isPro } from '@/lib/pro';
import { checkSessionError } from '@/lib/session';
import { tr } from '@/lib/i18n';
import { useTourTabs } from '@/lib/tour';

const TABS = ['Mis eventos', 'Otros eventos', 'Historial'] as const;

export default function Events() {
  const tabSpace = useTabSpace();
  const online = useOnline();
  const { data, error, reload } = useEvents();
  const pro = isPro(useAuth().profile);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mis eventos');
  useTourTabs('events', setTab);
  const [creating, setCreating] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const past = useEventHistory(tab === 'Historial');

  const events = data?.events ?? [];
  const upcoming = events.filter((e) => !hasStarted(e));
  const history = withStarted(past.data ?? [], events);
  const isOnline = useOnlinePlayers('events', [...events, ...(data?.others ?? [])].map((e) => e.owner.id));
  const groups: [title: string, list: GameEvent[]][] = [
    [tr('Invitaciones'), upcoming.filter((e) => e.status === 'pending')],
    [tr('Próximos'), upcoming.filter((e) => e.status === 'owner' || e.status === 'accepted')],
    [tr('No vas'), upcoming.filter((e) => e.status === 'declined')],
  ];

  async function respond(event: GameEvent, accept: boolean) {
    if (!online) return setFailed(OFFLINE_ERROR);
    setAnswering(event.id);
    setFailed(null);
    try {
      await respondEvent(event.id, accept);
      await reload();
    } catch (e) {
      checkSessionError(e);
      setFailed(friendlyError(e));
    }
    setAnswering(null);
  }

  let index = 0;
  return (
    <TabScene name="events">
      <Background tint="#2a1b4b">
        <Header title={tr('Eventos')} subtitle={tr('Organiza partidas con tus amigos')} right={(
          <Pressy label={tr('Crear evento')} onPress={() => setCreating(true)}
            className="h-10 w-10 items-center justify-center rounded-full bg-indigo-500">
            <Plus color="#fff" size={22} />
          </Pressy>
        )} />
        <View className="pb-1">
          <Segmented options={TABS} value={tab} onChange={setTab} tour="events" />
        </View>
        <ErrorNote message={failed ?? error ?? (tab === 'Historial' ? past.error : null)} />
        {tab === 'Historial' ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}>
            {history.length ? (
              <>
                <Section title={tr('Ya pasaron')} note={String(history.length)} />
                <View className="gap-4 px-5">
                  {history.map((event, i) => (
                    <Animated.View key={event.id} entering={FadeInDown.delay(Math.min(i, 6) * 50)}>
                      <EventCard event={event} />
                    </Animated.View>
                  ))}
                </View>
              </>
            ) : !past.data && !past.error && online ? (
              <RowsSkeleton count={4} />
            ) : (
              <View className="px-5 pt-4">
                <Empty icon={History} text={tr('Aquí quedarán, durante 90 días, los eventos que organices y a los que vayas cuando pase su fecha.')} />
              </View>
            )}
          </ScrollView>
        ) : tab === 'Otros eventos' ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}>
            {!pro ? (
              <View className="px-5 pt-4">
                <ProLock text={tr('Hazte PRO para ver los eventos de todos los jugadores.')} />
              </View>
            ) : !data && !error ? (
              <RowsSkeleton count={4} />
            ) : data && !data.others.length ? (
              <View className="px-5 pt-4">
                <Empty icon={CalendarDays} text={tr('Ahora mismo no hay eventos de otros jugadores.')} />
              </View>
            ) : data && (
              <>
                <Section title={tr('De otros jugadores')} note={String(data.others.length)} />
                <View className="gap-4 px-5">
                  {data.others.map((event, i) => (
                    <Animated.View key={event.id} entering={FadeInDown.delay(Math.min(i, 6) * 50)}>
                      <EventCard event={event} online={isOnline(event.owner.id)} />
                    </Animated.View>
                  ))}
                </View>
              </>
            )}
          </ScrollView>
        ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}>
          {!data && !error && <RowsSkeleton count={4} />}
          {data && !upcoming.length && (
            <View className="gap-2 px-5 pt-4">
              <Empty icon={CalendarDays} text={tr('No tienes eventos. Crea uno, elige el día y la hora e invita a tus amigos.')} />
              <Button title={tr('Crear evento')} icon={Plus} onPress={() => setCreating(true)} />
            </View>
          )}
          {groups.filter(([, list]) => list.length).map(([title, list]) => (
            <View key={title}>
              <Section title={title} note={list.length > 1 ? String(list.length) : undefined} />
              <View className="gap-4 px-5">
                {list.map((event) => (
                  <Animated.View key={event.id} entering={FadeInDown.delay(Math.min(index++, 6) * 50)}>
                    <EventCard event={event} online={isOnline(event.owner.id)} busy={answering === event.id} onRespond={(accept) => respond(event, accept)} />
                  </Animated.View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
        )}
        {creating && (
          <EventForm price={data?.price ?? EVENT_PRICE} onClose={() => setCreating(false)} onSaved={(id) => {
            setCreating(false);
            reload();
            router.push(`/event/${id}`);
          }} />
        )}
      </Background>
    </TabScene>
  );
}
