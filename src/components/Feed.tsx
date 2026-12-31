// Las piezas de Inicio, al estilo de Facebook: arriba, tu estado y los eventos como «historias». Las publicaciones son
// PostCard.
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Plus, Sparkles } from 'lucide-react-native';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn, FadeInRight, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

import { Avatar } from './Avatar';
import { Text } from './Text';
import { Pressy } from './ui';
import { EVENTS_ON, countdown, type GameEvent } from '@/lib/events';
import { tr } from '@/lib/i18n';
import type { Game, Player } from '@/lib/types';

const STORY_W = 104;
const STORY_H = 168;

/** Lo que tienen en común todas las historias: la forma y el borde (resaltado si hay algo pendiente) */
function Story({ label, onPress, highlight, colors, children }: {
  label: string;
  onPress: () => void;
  highlight?: boolean;
  colors: readonly [string, string];
  children: React.ReactNode;
}) {
  return (
    <Pressy label={label} onPress={onPress}>
      <View style={{
        width: STORY_W, height: STORY_H, borderRadius: 20, overflow: 'hidden',
        borderWidth: highlight ? 2 : 1, borderColor: highlight ? '#22d3ee' : '#ffffff26',
      }}>
        <LinearGradient colors={[colors[0], colors[1]]} locations={[0, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }}
          style={StyleSheet.absoluteFill} />
        {children}
      </View>
    </Pressy>
  );
}

/** Tu avatar con tu estado: a qué juegas ahora, o el «+» para añadirlo */
function MyStory({ me, game, onPress }: { me: Player; game?: Game | null; onPress: () => void }) {
  return (
    <Story label={game ? tr('Jugando a {game}', { game: game.title }) : tr('¿A qué juegas?')} onPress={onPress}
      colors={[`${game?.accent_color ?? me.avatar_color}dd`, '#0d1030']}>
      <View className="items-center" style={{ paddingTop: 34 }}>
        <View>
          <Avatar icon={me.avatar_icon} color={me.avatar_color} size={58} online player={me} crown="none" />
          {!game && (
            <View className="absolute -bottom-1 -right-1 h-6 w-6 items-center justify-center rounded-full border-2 border-[#0d1030] bg-cyan-500">
              <Plus size={14} color="#fff" strokeWidth={3} />
            </View>
          )}
        </View>
      </View>
      <View className="absolute bottom-0 left-0 right-0 items-center gap-0.5 px-2 pb-3">
        {game ? (
          <>
            <Text className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">{tr('Jugando a')}</Text>
            <Text className="text-center text-[13px] font-black text-white" numberOfLines={2} style={{ color: '#fff' }}>{game.title}</Text>
          </>
        ) : (
          <Text className="text-center text-[13px] font-bold text-white" numberOfLines={2} style={{ color: '#fff' }}>{tr('¿A qué juegas?')}</Text>
        )}
      </View>
    </Story>
  );
}

function EventStory({ event, online }: { event: GameEvent; online: boolean }) {
  const invited = event.status === 'pending';
  return (
    <Story label={`${event.title}. ${countdown(event.starts_at)}`} onPress={() => router.push(`/event/${event.id}`)}
      highlight={invited} colors={[event.color, '#0d1030']}>
      <View className="absolute left-2 top-2">
        <Avatar icon={event.owner.avatar_icon} color={event.owner.avatar_color} size={34} online={online} player={event.owner} />
      </View>
      {invited && (
        <View className="absolute right-2 top-2 rounded-full bg-cyan-500 px-2 py-0.5">
          <Text className="text-[9px] font-black uppercase text-white" style={{ color: '#fff' }}>{tr('Invitación')}</Text>
        </View>
      )}
      <View className="absolute bottom-0 left-0 right-0 gap-0.5 px-2.5 pb-3">
        {!!event.game && <Text className="text-[10px] font-bold text-white/80" numberOfLines={1} style={{ color: '#ffffffcc' }}>{event.game.title}</Text>}
        <Text className="text-[14px] font-black leading-[17px] text-white" numberOfLines={2} style={{ color: '#fff' }}>{event.title}</Text>
        <Text className="text-[10px] font-semibold text-white" numberOfLines={1} style={{ color: '#fff' }}>{countdown(event.starts_at)}</Text>
      </View>
    </Story>
  );
}

function NewEventStory() {
  return (
    <Story label={tr('Crear evento')} onPress={() => router.push('/events')} colors={['#312e81', '#0d1030']}>
      <View className="flex-1 items-center justify-center gap-2 px-2">
        <View className="h-11 w-11 items-center justify-center rounded-full bg-indigo-500">
          <Plus size={22} color="#fff" strokeWidth={3} />
        </View>
        <Text className="text-center text-[13px] font-bold text-white" style={{ color: '#fff' }}>{tr('Crear evento')}</Text>
      </View>
    </Story>
  );
}

/** La fila de arriba: tu estado, crear un evento y, detrás, los próximos eventos (las invitaciones sin contestar, primero) */
export function Stories({ me, game, events, isOnline, onStatus }: {
  me: Player | null;
  /** a lo que juegas tú ahora */
  game?: Game | null;
  events: GameEvent[];
  isOnline: (id: string) => boolean;
  onStatus: () => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}>
      {me && <MyStory me={me} game={game} onPress={onStatus} />}
      {EVENTS_ON && <NewEventStory />}
      {events.map((event, i) => (
        <Animated.View key={event.id} entering={FadeInRight.delay(Math.min(i, 6) * 60)}>
          <EventStory event={event} online={isOnline(event.owner.id)} />
        </Animated.View>
      ))}
    </ScrollView>
  );
}

/** El separador entre las historias y las publicaciones: dos líneas de luz que se apagan hacia los lados y una etiqueta que respira */
export function Divider({ label }: { label: string }) {
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 1700 }), withTiming(0, { duration: 1700 })), -1);
  }, [glow]);
  const pulse = useAnimatedStyle(() => ({
    opacity: 0.7 + glow.value * 0.3,
    boxShadow: `0 0 ${6 + glow.value * 10}px 1px rgba(99, 102, 241, ${0.25 + glow.value * 0.35})`,
  }));
  return (
    <Animated.View entering={FadeIn.duration(500)} className="mx-5 mb-4 mt-1 flex-row items-center gap-3">
      <LinearGradient colors={['#22d3ee00', '#22d3ee', '#6366f1']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={{ flex: 1, height: 2, borderRadius: 1 }} />
      <Animated.View style={pulse} className="flex-row items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/15 px-4 py-1.5">
        <Sparkles size={13} color="#22d3ee" />
        <Text className="text-[11px] font-black uppercase tracking-widest text-indigo-100">{label}</Text>
        <Sparkles size={13} color="#e879f9" />
      </Animated.View>
      <LinearGradient colors={['#6366f1', '#e879f9', '#e879f900']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={{ flex: 1, height: 2, borderRadius: 1 }} />
    </Animated.View>
  );
}
