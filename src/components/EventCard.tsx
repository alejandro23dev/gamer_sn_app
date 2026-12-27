// Un evento en la lista: su color, su juego, título, fecha, quién lo organiza y cuántos van. Si te han invitado y aún no has
// contestado, lleva los botones para aceptar o rechazar. Todos los textos van en blanco sólido: sobre cualquier color
// se leen igual
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Check, Clock, Users, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Avatar } from './Avatar';
import { GameCard } from './GameArt';
import { Text } from './Text';
import { Button, Pressy } from './ui';
import { countdown, eventDate, goingCount, hasStarted, type GameEvent } from '@/lib/events';
import { cardShadow } from '@/lib/theme';
import { tr } from '@/lib/i18n';

const STATUS = {
  owner: { text: 'Organizas tú', past: 'Lo organizaste', bg: '#b4530999' },
  accepted: { text: 'Vas', past: 'Fuiste', bg: '#04785799' },
  pending: { text: 'Sin contestar', past: 'Sin contestar', bg: '#0e749099' },
  declined: { text: 'No vas', past: 'No vas', bg: '#00000066' },
} as const;

export function EventCard({ event, online, busy, onRespond }: {
  event: GameEvent;
  /** quien lo organiza está en línea */
  online?: boolean;
  /** mientras se envía la respuesta */
  busy?: boolean;
  onRespond?: (accept: boolean) => void;
}) {
  const started = hasStarted(event);
  // en los de otros jugadores no hay papel que enseñar
  const status = event.status === 'open' ? null : STATUS[event.status];
  const ask = event.status === 'pending' && !started && onRespond;
  return (
    <View className="gap-2.5">
      <View style={{ borderRadius: 24, boxShadow: started ? undefined : cardShadow(event.color), opacity: started ? 0.7 : 1 }}>
        <Pressy label={`${event.title}. ${eventDate(event.starts_at)}`} onPress={() => router.push(`/event/${event.id}`)}>
          <View className="overflow-hidden rounded-3xl border border-white/20">
            <LinearGradient colors={[event.color, `${event.color}99`, '#0d1030']} locations={[0, 0.55, 1]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View className="gap-3 p-4">
              <View className="flex-row items-start gap-3">
                {event.game && <GameCard game={event.game} width={58} />}
                <View className="flex-1">
                  <Text className="text-xl font-black text-white" style={{ color: '#fff' }} numberOfLines={2}>{event.title}</Text>
                  <Text className="text-sm font-bold text-white" style={{ color: '#fff' }} numberOfLines={1}>
                    {event.game?.title ?? tr('Juego retirado')}
                  </Text>
                  <Text className="mt-1 text-sm font-semibold text-white" style={{ color: '#fff' }}>{eventDate(event.starts_at)}</Text>
                  <View className="mt-1 flex-row items-center gap-1">
                    <Clock size={12} color="#fff" />
                    <Text className="text-xs font-semibold text-white" style={{ color: '#fff' }}>{countdown(event.starts_at)}</Text>
                  </View>
                </View>
                {status && (
                  <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: status.bg }}>
                    <Text className="text-xs font-bold text-white" style={{ color: '#fff' }}>{tr(started ? status.past : status.text)}</Text>
                  </View>
                )}
              </View>
              <View className="flex-row items-center gap-3">
                <View className="flex-1 flex-row items-center gap-2">
                  <Avatar icon={event.owner.avatar_icon} color={event.owner.avatar_color} size={28} online={online} player={event.owner} />
                  <Text className="shrink text-sm font-semibold text-white" style={{ color: '#fff' }} numberOfLines={1}>
                    {event.status === 'owner' ? tr('Tu evento') : tr('De {name}', { name: event.owner.alias })}
                  </Text>
                </View>
                <View accessible accessibilityLabel={tr('Van {n}', { n: goingCount(event) })}
                  className="flex-row items-center gap-1 rounded-full bg-black/30 px-2.5 py-1">
                  <Users size={13} color="#fff" />
                  <Text className="text-xs font-bold text-white" style={{ color: '#fff' }}>{goingCount(event)}</Text>
                </View>
              </View>
            </View>
          </View>
        </Pressy>
      </View>
      {ask && (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button title={tr('Rechazar')} icon={X} variant="ghost" disabled={busy} onPress={() => onRespond(false)} />
          </View>
          <View className="flex-1">
            <Button title={tr('Aceptar')} icon={Check} loading={busy} onPress={() => onRespond(true)} />
          </View>
        </View>
      )}
    </View>
  );
}
