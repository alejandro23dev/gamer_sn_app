import { Star } from 'lucide-react-native';
import { View } from 'react-native';

import { Pressy } from './ui';
import { useFavorites } from '@/hooks/useFavorites';
import type { Game } from '@/lib/types';
import { tr } from '@/lib/i18n';

/** Estrella para marcar o quitar un favorito. Se coloca encima de la portada */
export function FavoriteButton({ game, size = 30 }: { game: Game; size?: number }) {
  const { isFavorite, toggle } = useFavorites();
  const on = isFavorite(game.id);
  return (
    <Pressy label={tr(on ? 'Quitar {game} de favoritos' : 'Marcar {game} como favorito', { game: game.title })}
      onPress={() => toggle(game.id)}>
      <View className="items-center justify-center rounded-full bg-black/60" style={{ width: size, height: size }}>
        <Star size={size * 0.55} color={on ? '#fbbf24' : '#fff'} fill={on ? '#fbbf24' : 'transparent'} />
      </View>
    </Pressy>
  );
}
