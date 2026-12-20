import { Star } from 'lucide-react-native';
import { View } from 'react-native';

import { Pressy } from './ui';
import { useFavorites, type FavoriteKind } from '@/hooks/useFavorites';
import { tr } from '@/lib/i18n';

/** Estrella para marcar o quitar una sala o un juego favorito. Se coloca encima de la tarjeta */
export function FavoriteButton({ item, kind = 'rooms', size = 30 }: {
  item: { id: string; title: string };
  kind?: FavoriteKind;
  size?: number;
}) {
  const { isFavorite, toggle } = useFavorites(kind);
  const on = isFavorite(item.id);
  return (
    <Pressy onPress={() => toggle(item.id)}
      label={kind === 'games'
        ? tr(on ? 'Quitar {game} de favoritos' : 'Marcar {game} como favorito', { game: item.title })
        : tr(on ? 'Quitar {room} de favoritas' : 'Marcar {room} como favorita', { room: item.title })}>
      <View className="items-center justify-center rounded-full bg-black/60" style={{ width: size, height: size }}>
        <Star size={size * 0.55} color={on ? '#fbbf24' : '#fff'} fill={on ? '#fbbf24' : 'transparent'} />
      </View>
    </Pressy>
  );
}
