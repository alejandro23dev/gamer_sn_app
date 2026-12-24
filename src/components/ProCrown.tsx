// La corona dorada de los PRO Player. La pone Avatar en todas las vistas; donde no hay avatar (el chat de una sala),
// va junto al nombre.
import { Crown } from 'lucide-react-native';
import { View } from 'react-native';

import { colors } from '@/lib/theme';

export function ProCrown({ size = 20, border = 2 }: { size?: number; border?: number }) {
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2, borderWidth: border, borderColor: colors.night,
      backgroundColor: '#fbbf24', alignItems: 'center', justifyContent: 'center',
    }}>
      <Crown size={size / 2} color="#451a03" fill="#451a03" />
    </View>
  );
}
