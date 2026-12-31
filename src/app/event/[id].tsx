// Un evento: cuándo es, quién lo organiza y quién va. El invitado lo acepta o lo rechaza; el organizador lo edita,
// invita a más amigos, quita invitados o lo cancela. Un PRO ve también los de otros jugadores, solo para mirar: quién
// lo organiza y cuántos van, sin los invitados. Cuando empieza pasa al historial: se ve, pero ya no se puede cambiar nada
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import {
  CalendarDays, Check, ChevronLeft, Clock, PenLine, Trash2, UserMinus, UserPlus, Users, X,
} from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { GameCard } from '@/components/GameArt';
import { showDialog } from '@/components/Dialog';
import { EventForm } from '@/components/EventForm';
import { InviteSheet } from '@/components/InviteSheet';
import { RoomSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useEventHistory, useEvents } from '@/hooks/useEvents';
import { useOnline } from '@/hooks/useNetwork';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import {
  EVENTS_HOME, countdown, deleteEvent, eventDate, goingCount, hasStarted, inviteToEvent, removeEventMember, respondEvent,
  type EventPerson, type EventStatus,
} from '@/lib/events';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

function Person({ person, online, me, note, onRemove }: {
  person: EventPerson;
  online: boolean;
  me: string;
  note?: string;
  onRemove?: () => void;
}) {
  return (
    <Pressy label={person.alias} disabled={person.id === me} onPress={() => router.push(`/player/${person.id}`)}>
      <View className="mx-5 mb-2 flex-row items-center gap-3 rounded-2xl border border-white/5 bg-white/5 p-2.5">
        <Avatar icon={person.avatar_icon} color={person.avatar_color} size={40} online={online} player={person} />
        <View className="flex-1">
          <Text className="text-base font-semibold text-white" numberOfLines={1}>
            {person.id === me ? tr('{name} (tú)', { name: person.alias }) : person.alias}
          </Text>
          {!!note && <Text className="text-xs text-amber-300">{note}</Text>}
        </View>
        {onRemove && (
          <Pressy label={tr('Quitar a {name} del evento', { name: person.alias })} onPress={onRemove}
            className="h-9 w-9 items-center justify-center rounded-full bg-white/10">
            <UserMinus size={17} color="#fca5a5" />
          </Pressy>
        )}
      </View>
    </Pressy>
  );
}

const GROUPS: [EventStatus, string][] = [['accepted', tr('Van')], ['pending', tr('Sin contestar')], ['declined', tr('No van')]];

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const me = useAuth().session!.user.id;
  const online = useOnline();
  const { data, error, reload } = useEvents(15000);
  const coming = data?.events.find((e) => e.id === id) ?? data?.others.find((e) => e.id === id);
  const past = useEventHistory(!!data && !coming);
  const event = coming ?? past.data?.find((e) => e.id === id);
  const isOnline = useOnlinePlayers('event', event ? [event.owner.id, ...event.members.map((m) => m.id)] : []);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [inviting, setInviting] = useState(false);

  async function act(what: string, action: () => Promise<unknown>) {
    if (!online) return setFailed(OFFLINE_ERROR);
    setBusy(what);
    setFailed(null);
    try {
      await action();
      await reload();
    } catch (e) {
      checkSessionError(e);
      setFailed(friendlyError(e));
    }
    setBusy(null);
  }

  async function cancel() {
    if (!event) return;
    const accepted = await showDialog({
      title: tr('¿Cancelar el evento?'),
      message: tr('Se borrará «{title}» y se avisará a los invitados. No se puede deshacer.', { title: event.title }),
      confirmText: tr('Cancelar evento'), cancelText: tr('Volver'), danger: true, icon: Trash2,
    });
    if (accepted) {
      await act('delete', () => deleteEvent(event.id));
      router.back();
    }
  }

  async function remove(person: EventPerson) {
    if (!event) return;
    const accepted = await showDialog({
      title: tr('¿Quitar del evento?'),
      message: tr('{name} dejará de estar invitado a «{title}».', { name: person.alias, title: event.title }),
      confirmText: tr('Quitar'), cancelText: tr('Cancelar'), danger: true, icon: UserMinus,
    });
    if (accepted) act('remove', () => removeEventMember(event.id, person.id));
  }

  const back = (
    <View style={{ position: 'absolute', left: 16, top: insets.top + 8 }}>
      <Pressy label={tr('Volver')} onPress={() => (router.canGoBack() ? router.back() : router.replace(EVENTS_HOME))}
        className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
        <ChevronLeft color="#fff" size={22} />
      </Pressy>
    </View>
  );

  if (!event) {
    return (
      <View className="flex-1 bg-night">
        {(data && (past.data || past.error || !online)) || error ? (
          <View style={{ paddingTop: insets.top + 80 }}>
            <ErrorNote message={error ?? past.error} />
            <Empty icon={CalendarDays} text={tr('Este evento ya no está disponible.')} />
          </View>
        ) : (
          <RoomSkeleton />
        )}
        {back}
      </View>
    );
  }

  const started = hasStarted(event);
  const owner = event.status === 'owner';
  const open = event.status === 'open';
  const exclude = event.members.filter((m) => m.status !== 'declined').map((m) => m.id);

  return (
    <View className="flex-1 bg-night">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={{ paddingTop: insets.top + 64 }} className="px-5 pb-6">
          <LinearGradient colors={[event.color, `${event.color}66`, colors.night]} locations={[0, 0.6, 1]}
            style={StyleSheet.absoluteFill} />
          <View className="flex-row items-end gap-4">
            {event.game && (
              <Pressy label={tr('Ver el juego {game}', { game: event.game.title })} onPress={() => router.push(`/game/${event.game!.id}`)}>
                <GameCard game={event.game} width={84} />
              </Pressy>
            )}
            <View className="flex-1">
              <Text className="text-3xl font-black text-white" style={{ color: '#fff' }}>{event.title}</Text>
              <Text className="mt-1 text-base font-bold text-white" style={{ color: '#fff' }}>
                {event.game?.title ?? tr('Juego retirado')}
              </Text>
            </View>
          </View>
          <View className="mt-4 flex-row flex-wrap gap-2">
            <View className="flex-row items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5">
              <CalendarDays size={15} color="#fff" />
              <Text className="text-sm font-bold text-white" style={{ color: '#fff' }}>{eventDate(event.starts_at)}</Text>
            </View>
            <View className="flex-row items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5">
              <Clock size={15} color="#fff" />
              <Text className="text-sm font-bold text-white" style={{ color: '#fff' }}>{countdown(event.starts_at)}</Text>
            </View>
            <View className="flex-row items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5">
              <Users size={15} color="#fff" />
              <Text className="text-sm font-bold text-white" style={{ color: '#fff' }}>{tr('Van {n}', { n: goingCount(event) })}</Text>
            </View>
          </View>
        </View>

        <Animated.View entering={FadeInDown.duration(250)} style={{ gap: 12, paddingHorizontal: 20 }}>
          <ErrorNote message={failed} />
          {!started && event.status === 'pending' && (
            <>
              <Text className="text-center text-sm text-slate-300">
                {tr('{name} te ha invitado. ¿Vas a ir?', { name: event.owner.alias })}
              </Text>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Button title={tr('Rechazar')} icon={X} variant="ghost" loading={busy === 'no'} disabled={!!busy}
                    onPress={() => act('no', () => respondEvent(event.id, false))} />
                </View>
                <View className="flex-1">
                  <Button title={tr('Aceptar')} icon={Check} loading={busy === 'yes'} disabled={!!busy}
                    onPress={() => act('yes', () => respondEvent(event.id, true))} />
                </View>
              </View>
            </>
          )}
          {!started && event.status === 'accepted' && (
            <>
              <Text className="text-center text-sm text-emerald-300">{tr('Vas a este evento. El día antes te avisaremos.')}</Text>
              <Button title={tr('Ya no voy')} icon={X} variant="ghost" loading={busy === 'no'} disabled={!!busy}
                onPress={() => act('no', () => respondEvent(event.id, false))} />
            </>
          )}
          {!started && event.status === 'declined' && (
            <>
              <Text className="text-center text-sm text-slate-400">{tr('Rechazaste la invitación. Aún puedes cambiar de idea.')}</Text>
              <Button title={tr('Aceptar')} icon={Check} loading={busy === 'yes'} disabled={!!busy}
                onPress={() => act('yes', () => respondEvent(event.id, true))} />
            </>
          )}
          {owner && !started && (
            <>
              <Button title={tr('Invitar amigos')} icon={UserPlus} onPress={() => setInviting(true)} />
              <Button title={tr('Editar evento')} icon={PenLine} variant="ghost" onPress={() => setEditing(true)} />
            </>
          )}
          {!started && open && (
            <Text className="text-center text-sm text-slate-300">
              {tr('Es un evento de {name}. Si quieres ir, pídele que te invite.', { name: event.owner.alias })}
            </Text>
          )}
          {started && <Text className="text-center text-sm text-slate-400">{tr('Este evento está en tu historial: ya no se puede cambiar.')}</Text>}
        </Animated.View>

        <Section title={tr('Organiza')} />
        <Person person={event.owner} online={isOnline(event.owner.id)} me={me} />
        {!open && GROUPS.map(([status, title]) => {
          const list = event.members.filter((m) => m.status === status);
          return list.length ? (
            <View key={status}>
              <Section title={`${title} (${list.length})`} />
              {list.map((m) => (
                <Person key={m.id} person={m} online={isOnline(m.id)} me={me} onRemove={owner && !started ? () => remove(m) : undefined} />
              ))}
            </View>
          ) : null;
        })}
        {!open && !event.members.length && (
          <Empty icon={UserPlus} text={owner ? tr('Aún no has invitado a nadie.') : tr('Todavía no hay más invitados.')} />
        )}

        {owner && !started && (
          <View className="px-5 pt-6">
            <Button title={tr('Cancelar evento')} icon={Trash2} variant="danger" loading={busy === 'delete'} disabled={!!busy} onPress={cancel} />
          </View>
        )}
      </ScrollView>
      {back}

      {editing && (
        <EventForm event={event} price={data?.price ?? 0} onClose={() => setEditing(false)} onSaved={() => {
          setEditing(false);
          reload();
        }} />
      )}
      {inviting && (
        <InviteSheet visible onClose={() => { setInviting(false); reload(); }}
          intro={tr('Le llegará un aviso para que acepte o rechace')} name={event.title} exclude={exclude}
          empty={tr('Ya has invitado a todos tus amigos.')}
          send={async (friend) => void (await inviteToEvent(event.id, [friend]))} />
      )}
    </View>
  );
}
