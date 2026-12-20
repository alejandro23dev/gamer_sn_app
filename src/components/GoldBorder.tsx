// Marco dorado con un brillo que gira alrededor: distingue al Juego del año
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';

const WIDTH = 3;
const GOLD = ['#8a5a00', '#fbbf24', '#fffbea', '#fbbf24', '#8a5a00', '#fbbf24', '#fffbea', '#fbbf24', '#8a5a00'] as const;

/** Ocupa todo su contenedor. Pensado para portadas verticales: en una apaisada el giro no la cubriría */
export function GoldBorder({ radius, children }: { radius: number; children: ReactNode }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withRepeat(withTiming(360, { duration: 2800, easing: Easing.linear }), -1);
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, boxShadow: '0 0 12px 1px rgba(251, 191, 36, 0.75)' }]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        {/* más grande que el marco, para que al girar no queden esquinas vacías */}
        <Animated.View style={[{ position: 'absolute', left: '-50%', top: '-50%', width: '200%', height: '200%' }, spin]}>
          <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={{ position: 'absolute', left: WIDTH, top: WIDTH, right: WIDTH, bottom: WIDTH, borderRadius: radius - WIDTH, overflow: 'hidden' }}>
          {children}
        </View>
      </View>
    </View>
  );
}
