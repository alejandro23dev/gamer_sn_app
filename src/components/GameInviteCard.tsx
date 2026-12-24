// Invitación a jugar dentro del chat: el dibujo del juego, el texto y un botón que lo abre
import { router } from 'expo-router';
import { Gamepad2 } from 'lucide-react-native';
import { View } from 'react-native';

import { GameBanner } from './GameArt';
import { Text } from './Text';
import { Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

export function GameInviteCard({ gameId, title, mine }: { gameId: string; title: string; mine: boolean }) {
  // mientras no se conoce el juego (catálogo sin descargar, retirado...), uno neutro
  const game = useAppData().gameById.get(gameId) ?? { title, accent_color: colors.accent };
  return (
    <View style={{ width: 232 }} className="gap-2.5">
      <View style={{ width: 232, height: 110 }}>
        <GameBanner game={game} box={76} radius={18} />
      </View>
      <Text className="text-base font-bold text-white">{tr('¡Te invito a jugar a {game}!', { game: title })}</Text>
      <Pressy label={tr('Ir a {game}', { game: title })} onPress={() => router.push(`/game/${gameId}`)}
        className={`h-10 flex-row items-center justify-center gap-2 rounded-full ${mine ? 'bg-white/20' : 'bg-indigo-500'}`}>
        <Gamepad2 size={16} color="#fff" />
        <View>
          <Text className="text-sm font-bold text-white">{mine ? tr('Ver el juego') : tr('Unirme a jugar')}</Text>
        </View>
      </Pressy>
    </View>
  );
}
