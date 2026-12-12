// Ficha del juego: Juego del año, compañía, modo de juego y crossplay
import { Building2, Shuffle, Trophy, Users, type LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { Game } from '@/lib/types';

const PLAY_MODES = {
  solo: 'Un jugador', coop: 'Cooperativo', both: 'Solo y cooperativo', versus: 'Multijugador competitivo',
};

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <View className="flex-row items-center gap-3">
      <Icon color="#94a3b8" size={18} />
      <Text className="text-sm text-slate-400">{label}</Text>
      <Text className="flex-1 text-right text-sm font-semibold text-white">{value}</Text>
    </View>
  );
}

export function GameInfo({ game }: { game: Game }) {
  // sin ningún dato todavía no se muestra una ficha vacía
  if (!game.is_goty && !game.developer && !game.play_mode && game.crossplay == null) return null;
  return (
    <View className={`gap-3 rounded-2xl border p-4 ${game.is_goty ? 'border-amber-400/60 bg-amber-400/10' : 'border-white/10 bg-white/5'}`}>
      {game.is_goty && (
        <View className="flex-row items-center gap-2">
          <Trophy color="#fbbf24" size={20} />
          <Text className="text-base font-black uppercase text-amber-300">Juego del año</Text>
        </View>
      )}
      <Row icon={Building2} label="Compañía" value={game.developer || 'Sin indicar'} />
      <Row icon={Users} label="Modo" value={game.play_mode ? PLAY_MODES[game.play_mode] : 'Sin indicar'} />
      <Row icon={Shuffle} label="Crossplay" value={game.crossplay == null ? 'Sin confirmar' : game.crossplay ? 'Sí' : 'No'} />
    </View>
  );
}
