import { Hexagon } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from './Text';

const GOLD = '#fbbf24';

/** Saldo de GAMER POINTS */
export function GpChip({ points }: { points: number }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1.5"
      accessibilityLabel={`${points} Gamer Points`}>
      <Hexagon size={14} color={GOLD} fill={GOLD} />
      <Text className="text-sm font-black text-amber-200">{points.toLocaleString()} GP</Text>
    </View>
  );
}
