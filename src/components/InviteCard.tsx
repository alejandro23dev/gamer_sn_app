// Invitación a jugar dentro del chat: portada del juego, el texto y un botón que abre el juego
import { router } from 'expo-router';
import { Gamepad2 } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { GameArt } from './GameArt';
import { Pressy } from './ui';
import type { Game } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function InviteCard({ game, mine }: { game: Game; mine: boolean }) {
  return (
    <View style={{ width: 232 }} className="gap-2.5">
      <View style={{ width: 232, height: 130 }}>
        <GameArt game={game} wide radius={18} />
      </View>
      <Text className="text-base font-bold text-white">{tr('¡Te invito a jugar a {game}!', { game: game.title })}</Text>
      <Pressy label={tr('Ir a {game}', { game: game.title })} onPress={() => router.push(`/game/${game.id}`)}
        className={`h-10 flex-row items-center justify-center gap-2 rounded-full ${mine ? 'bg-white/20' : 'bg-indigo-500'}`}>
        <Gamepad2 size={16} color="#fff" />
        <View>
          <Text className="text-sm font-bold text-white">{mine ? tr('Ver el juego') : tr('Unirme a jugar')}</Text>
        </View>
      </Pressy>
    </View>
  );
}
