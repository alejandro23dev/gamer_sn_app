// Crear o editar un evento: título, a qué juego, color, día y hora y, al crearlo, a qué amigos se invita
import { Check, CalendarPlus, Gamepad2, PenLine, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Avatar } from './Avatar';
import { GameCard } from './GameArt';
import { SchedulePicker } from './SchedulePicker';
import { PickerSheet, Sheet } from './Sheet';
import { Text } from './Text';
import { Button, Empty, ErrorNote, Field, Pressy, Section } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { usePinnedFriends } from '@/hooks/usePinnedFriends';
import { friendlyError } from '@/lib/errors';
import {
  EVENT_COLORS, MAX_GUESTS, MIN_LEAD_MS, countdown, createEvent, eventDate, updateEvent, type GameEvent,
} from '@/lib/events';
import { newId } from '@/lib/id';
import { readCache, writeCache } from '@/lib/local';
import { checkSessionError } from '@/lib/session';
import type { Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

/** Mañana a las 21:00 */
function tomorrowNight() {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 21, 0);
}

export function EventForm({ event, price, onClose, onSaved }: {
  /** el evento que se edita; sin él se crea uno */
  event?: GameEvent;
  /** lo que cuesta crearlo, en GP (editarlo es gratis) */
  price: number;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { session, profile, refreshProfile } = useAuth();
  const me = session!.user.id;
  const { friendships, people, gameById } = useAppData();
  const { sortFriends } = usePinnedFriends();
  const online = useOnline();
  const [id] = useState(() => event?.id ?? newId());
  const [title, setTitle] = useState(event?.title ?? '');
  const [color, setColor] = useState(event?.color ?? EVENT_COLORS[0]);
  const [startsAt, setStartsAt] = useState(() => (event ? new Date(event.starts_at) : tomorrowNight()));
  const [month, setMonth] = useState(() => new Date(startsAt.getFullYear(), startsAt.getMonth(), 1));
  // de entrada, el juego al que estás jugando
  const [gameId, setGameId] = useState(() => event?.game?.id ?? profile?.current_game_id ?? '');
  const [picking, setPicking] = useState(false);
  const [guests, setGuests] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // la hora de ahora, para saber si la elegida ya pasó; se pone al día cada medio minuto
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const friends = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? []));

  const game = gameById.get(gameId);
  const games = [...gameById.values()].sort((a, b) => a.title.localeCompare(b.title));
  const missing = event ? 0 : Math.max(0, price - (profile?.gp ?? 0));
  const short = title.trim().length < 3;
  // al editar, la fecha que ya tenía vale aunque falte poco
  const unchanged = !!event && startsAt.getTime() === Date.parse(event.starts_at);
  const tooSoon = !unchanged && startsAt.getTime() < now + MIN_LEAD_MS;

  const toggle = (friend: string) => setGuests((current) => (current.includes(friend)
    ? current.filter((g) => g !== friend)
    : current.length < MAX_GUESTS ? [...current, friend] : current));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const input = { title: title.trim(), color, startsAt, game: gameId };
      if (event) await updateEvent(id, input);
      else {
        const { gp } = await createEvent(id, input, guests);
        // el saldo se ve al momento; la sincronización trae el resto
        writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp });
        refreshProfile();
      }
      return onSaved(id);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  const note = !online ? tr('Necesitas conexión.')
    : missing ? tr('Te faltan {n} GP. Reclama tu racha cada día para conseguirlos.', { n: missing })
    : !game ? (event && !event.game ? tr('Ese juego ya no está en el catálogo. Elige otro.') : tr('Elige a qué juego vais a jugar.'))
    : short ? tr('El título necesita al menos 3 letras.')
      : tooSoon ? tr('Elige una hora que aún no haya pasado.')
        : null;

  return (
    <Sheet visible onClose={onClose} title={event ? tr('Editar evento') : tr('Crear evento')}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 8 }}>
        <View className="gap-2 px-5">
          <Field icon={PenLine} placeholder={tr('Título del evento')} value={title} maxLength={40}
            autoCapitalize="sentences" onChangeText={setTitle} />
        </View>

        <Section title={tr('¿A qué vais a jugar?')} />
        <Pressy label={game ? tr('Cambiar juego') : tr('Elegir juego')} onPress={() => setPicking(true)}>
          <View className={`mx-5 flex-row items-center gap-3 rounded-2xl border p-2.5 ${game ? 'border-white/10 bg-white/5' : 'border-cyan-300/50 bg-cyan-400/10'}`}>
            {game ? <GameCard game={game} width={46} /> : (
              <View className="h-[60px] w-[46px] items-center justify-center rounded-xl bg-white/10">
                <Gamepad2 size={22} color="#fff" />
              </View>
            )}
            <Text className="flex-1 text-base font-bold text-white" numberOfLines={2}>{game ? game.title : tr('Elegir juego')}</Text>
            <Text className="text-sm font-bold text-cyan-300">{game ? tr('Cambiar') : ''}</Text>
          </View>
        </Pressy>

        <Section title={tr('Color')} />
        <View className="flex-row flex-wrap gap-2.5 px-5">
          {EVENT_COLORS.map((c, i) => (
            <Pressy key={c} label={tr('Color {n}', { n: i + 1 })} onPress={() => setColor(c)}>
              <View className="h-9 w-9 items-center justify-center rounded-full border-2"
                style={{ backgroundColor: c, borderColor: color === c ? '#fff' : '#ffffff26' }}>
                {color === c && <Check size={16} color="#fff" />}
              </View>
            </Pressy>
          ))}
        </View>

        <Section title={tr('Día y hora')} />
        <SchedulePicker value={startsAt} month={month} color={color} onChange={setStartsAt} onMonth={setMonth} />
        <View className="mx-5 mt-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <Text className="text-base font-bold text-white">{eventDate(startsAt)}</Text>
          <Text className={`text-xs ${tooSoon ? 'text-red-300' : 'text-slate-400'}`}>
            {tooSoon ? tr('Esa hora ya ha pasado.') : countdown(startsAt.toISOString())}
          </Text>
        </View>

        {!event && (
          <>
            <Section title={tr('Invitar amigos')} note={guests.length ? String(guests.length) : undefined} />
            {friends.length ? friends.map((friend) => {
              const on = guests.includes(friend.id);
              return (
                <Pressy key={friend.id} label={on ? tr('No invitar a {name}', { name: friend.alias }) : tr('Invitar a {name}', { name: friend.alias })}
                  onPress={() => toggle(friend.id)}>
                  <View className={`mx-5 mb-2 flex-row items-center gap-3 rounded-2xl border p-2.5 ${on ? 'border-cyan-300/60 bg-cyan-400/10' : 'border-white/5 bg-white/5'}`}>
                    <Avatar icon={friend.avatar_icon} color={friend.avatar_color} size={40} online={friend.is_online} player={friend} />
                    <Text className="flex-1 text-base font-semibold text-white" numberOfLines={1}>{friend.alias}</Text>
                    <View className={`h-7 w-7 items-center justify-center rounded-full border-2 ${on ? 'border-cyan-300 bg-cyan-400' : 'border-white/25'}`}>
                      {on && <Check size={15} color="#0b1020" strokeWidth={3} />}
                    </View>
                  </View>
                </Pressy>
              );
            }) : (
              <Empty icon={Users} text={tr('Aún no tienes amigos a los que invitar. Añádelos desde Social.')} />
            )}
          </>
        )}

        <View className="gap-2 px-5 pt-4">
          <ErrorNote message={error} />
          <Button title={event ? tr('Guardar cambios') : tr('Crear evento por {price} GP', { price })} icon={event ? Check : CalendarPlus}
            loading={busy} disabled={!online || missing > 0 || !game || short || tooSoon} onPress={save} />
          {note && <Text className="text-center text-xs leading-4 text-slate-400">{note}</Text>}
          <Text className="text-center text-xs leading-4 text-slate-500">
            {event
              ? tr('El día antes, quienes vayan recibirán un aviso de que el evento está a punto de empezar.')
              : tr('Crear un evento cuesta {price} GP; si lo cancelas, no se devuelven. El día antes, quienes vayan recibirán un aviso.', { price })}
          </Text>
        </View>
      </ScrollView>
      <PickerSheet visible={picking} title={tr('¿A qué vais a jugar?')} selected={gameId}
        options={games.map((g) => ({ code: g.id, name: g.title }))}
        onSelect={setGameId} onClose={() => setPicking(false)} />
    </Sheet>
  );
}
