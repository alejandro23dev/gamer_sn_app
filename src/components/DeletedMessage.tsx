// «Se eliminó este mensaje»: texto inclinado con el icono de prohibido, igual dentro y fuera del chat
import { Ban } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from './Text';
import { tr } from '@/lib/i18n';

export function DeletedMessage({ mine, size = 14, color = '#94a3b8', textClassName = 'text-xs text-slate-400' }: {
  mine: boolean;
  size?: number;
  color?: string;
  textClassName?: string;
}) {
  return (
    <View className="shrink flex-row items-center gap-1.5">
      <Ban size={size} color={color} />
      <Text className={`shrink italic ${textClassName}`} numberOfLines={1}>
        {mine ? tr('Eliminaste este mensaje') : tr('Se eliminó este mensaje')}
      </Text>
    </View>
  );
}
