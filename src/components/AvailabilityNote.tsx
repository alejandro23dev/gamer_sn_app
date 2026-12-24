import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Text } from './Text';
import type { Availability } from '@/hooks/useAvailability';
import { colors } from '@/lib/theme';

const BAR = 0.35; // parte del ancho que ocupa el tramo que se mueve

/** Barra sin final: el tramo recorre la pista de izquierda a derecha mientras se espera al servidor */
function ProgressBar() {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [x]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * BAR + x.value * width * (1 + BAR) }],
  }));
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className="h-1 overflow-hidden rounded-full bg-white/10">
      <Animated.View style={[{ width: width * BAR, height: 4, borderRadius: 2, backgroundColor: colors.cyan }, slide]} />
    </View>
  );
}

/**
 * Lo que se muestra debajo de un campo mientras se comprueba si está libre:
 * la barra con el texto de espera, "disponible" al terminar o el fallo de la comprobación.
 * Que esté ocupado lo muestra el propio campo (error).
 */
export function AvailabilityNote({ availability, checking, available }: {
  availability: Availability;
  checking: string;
  available: string;
}) {
  const { status, error } = availability;
  if (status === 'checking') {
    return (
      <View accessible accessibilityLabel={checking} style={{ gap: 6, marginTop: -6 }}>
        <ProgressBar />
        <Text className="text-xs text-cyan-300">{checking}</Text>
      </View>
    );
  }
  if (status === 'available') {
    return (
      <Text className="ml-2 text-xs text-green-400" style={{ marginTop: -10 }}>{available}</Text>
    );
  }
  if (status === 'error') return <Text className="text-xs text-red-300" style={{ marginTop: -6 }}>{error}</Text>;
  return null;
}
