import { Star } from 'lucide-react-native';
import { View } from 'react-native';

import { Pressy } from './ui';
import { useFavorites } from '@/hooks/useFavorites';
import type { Room } from '@/lib/types';
import { tr } from '@/lib/i18n';

/** Estrella para marcar o quitar una favorita. Se coloca encima de la tarjeta */
export function FavoriteButton({ room, size = 30 }: { room: Room; size?: number }) {
  const { isFavorite, toggle } = useFavorites();
  const on = isFavorite(room.id);
  return (
    <Pressy label={tr(on ? 'Quitar {room} de favoritas' : 'Marcar {room} como favorita', { room: room.title })}
      onPress={() => toggle(room.id)}>
      <View className="items-center justify-center rounded-full bg-black/60" style={{ width: size, height: size }}>
        <Star size={size * 0.55} color={on ? '#fbbf24' : '#fff'} fill={on ? '#fbbf24' : 'transparent'} />
      </View>
    </Pressy>
  );
}
