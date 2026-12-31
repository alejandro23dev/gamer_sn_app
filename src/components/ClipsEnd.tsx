// La última página de Clips: sale al deslizar después del último, cuando ya no queda ninguno por ver.
import { CheckCheck, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from './Text';
import { Button } from './ui';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export function ClipsEnd({ height, bottom, onAgain }: {
  height: number;
  /** lo que tapa abajo la barra de pestañas */
  bottom: number;
  /** otro sorteo, desde el principio */
  onAgain: () => Promise<unknown>;
}) {
  const [loading, setLoading] = useState(false);

  async function again() {
    setLoading(true);
    await onAgain();
    setLoading(false);
  }

  return (
    <View className="items-center justify-center gap-3 px-8" style={{ height, paddingBottom: bottom }}>
      <View className="mb-2 h-20 w-20 items-center justify-center rounded-full bg-cyan-400/10">
        <CheckCheck size={38} color={colors.cyan} />
      </View>
      <Text className="text-center text-2xl font-black text-white">{tr('Ya has visto todos los clips')}</Text>
      <Text className="mb-3 text-center text-sm text-slate-400">{tr('Vuelve más tarde para ver los que publiquen otros jugadores.')}</Text>
      <Button title={tr('Volver a empezar')} icon={RotateCcw} loading={loading} onPress={again} />
    </View>
  );
}
