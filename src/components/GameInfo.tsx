// Ficha del juego en una línea, "Compañía · Modo · Crossplay", y el aviso de Juego del año
import { Trophy } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { Game } from '@/lib/types';

const PLAY_MODES = {
  solo: 'Un jugador', coop: 'Cooperativo', both: 'Solo y cooperativo', versus: 'Competitivo',
};

export function GameInfo({ game }: { game: Game }) {
  const known = [game.developer, game.play_mode && PLAY_MODES[game.play_mode]].filter(Boolean);
  // sin ningún dato no se escribe solo "sin confirmar"
  if (known.length || game.crossplay != null) {
    known.push(game.crossplay == null ? 'Crossplay sin confirmar' : game.crossplay ? 'Crossplay' : 'Sin crossplay');
  }
  return (
    <>
      {!!known.length && <Text className="mt-0.5 text-xs text-slate-300">{known.join(' · ')}</Text>}
      {game.is_goty && (
        <View className="mt-1 flex-row items-center gap-1.5">
          <Trophy color="#fbbf24" size={14} />
          <Text className="text-xs font-black uppercase text-amber-300">Juego del año</Text>
        </View>
      )}
    </>
  );
}
