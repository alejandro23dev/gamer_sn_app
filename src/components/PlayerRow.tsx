import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { ReactNode } from 'react';

import { Avatar } from './Avatar';
import { PlatformBadge } from './platforms';
import { Text } from './Text';
import { Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useOnline } from '@/hooks/useNetwork';
import { lastSeen } from '@/lib/dates';
import { flag } from '@/lib/places';
import type { Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function usePlayerStatus() {
  const { gameById } = useAppData();
  const online = useOnline();
  return (player: Player) => {
    if (!online) return { text: tr('Estado no disponible sin conexión'), className: 'text-slate-500' };
    const game = player.current_game_id ? gameById.get(player.current_game_id) : null;
    if (game) return { text: tr('Jugando a {game}', { game: game.title }), className: 'text-cyan-300' };
    if (player.is_online) return { text: tr('En línea'), className: 'text-emerald-400' };
    // sin fecha: nunca ha entrado o no quiere mostrarse
    return {
      text: player.last_online_at ? lastSeen(player.last_online_at) : tr('Desconectado'),
      className: 'text-slate-500',
    };
  };
}

export function PlayerRow({ player, index = 0, right, detail, preview, onPress, onLongPress }: {
  player: Player;
  index?: number;
  right?: ReactNode;
  detail?: string;
  /** en lugar de `detail`, para un texto con formato (el último mensaje) */
  preview?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const statusOf = usePlayerStatus();
  const online = useOnline();
  const status = statusOf(player);
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 40).duration(300)}>
      <View className="mx-5 mb-2 flex-row items-center gap-2 rounded-2xl border border-white/5 bg-white/5 p-3">
        <Pressy style={{ flex: 1 }} label={player.alias} className="flex-row items-center gap-3"
          onPress={onPress ?? (() => router.push(`/player/${player.id}`))} onLongPress={onLongPress}>
          <Avatar icon={player.avatar_icon} color={player.avatar_color} online={online && player.is_online} player={player} />
          <View className="flex-1">
            <View className="flex-row items-center gap-1.5">
              <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{player.alias}</Text>
              <PlatformBadge platform={player.platform} />
              {!!player.country && <Text className="text-base">{flag(player.country)}</Text>}
            </View>
            {preview ?? (
              <Text className={`text-xs ${detail ? 'text-slate-400' : status.className}`} numberOfLines={1}>
                {detail ?? status.text}
              </Text>
            )}
          </View>
        </Pressy>
        {right}
      </View>
    </Animated.View>
  );
}
