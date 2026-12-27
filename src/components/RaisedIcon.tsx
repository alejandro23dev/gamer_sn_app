// Un icono que, relleno (el corazón con Me gusta), lleva un borde que asoma un poco más por debajo, como si tuviera grosor, y una luz con los colores
// de la app que lo recorre, como el triángulo de PlayLoader.tsx. El borde es otro corazón detrás, con el trazo más ancho: así se ve igual en Android
// y en iOS, que no sabe poner sombra a un dibujo.
import { useIsFocused } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useLogoId } from './Logo';
import { colors } from '@/lib/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** El corazón de lucide, el único que se rellena, y lo que mide su borde */
const HEART = 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5';
const EDGE = 59.04;
/** Lo que ocupa la luz. El resto del borde queda oscuro, para que se la vea correr */
const LIGHT = EDGE * 0.5;
const DARK = '#3730a3';
const LAP_MS = 1500;
/** El trazo del borde (el del icono es 2). Con más de 4 se saldría del dibujo */
const RIM_WIDTH = 4;
/** Lo que baja el borde */
const DEPTH = 1;

const Rim = memo(function Rim({ size }: { size: number }) {
  const uid = useLogoId();
  const focused = useIsFocused(); // en una pantalla que no se ve, quieto
  // de EDGE a 0 es una vuelta entera: al repetirse no se nota el salto
  const offset = useSharedValue(EDGE);
  useEffect(() => {
    if (!focused) return;
    offset.set(EDGE);
    offset.set(withRepeat(withTiming(0, { duration: LAP_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(offset);
  }, [focused, offset]);
  const light = useAnimatedProps(() => ({ strokeDashoffset: offset.get() }));
  const line = { d: HEART, fill: 'none', strokeWidth: RIM_WIDTH, strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={styles.rim}>
      <Defs>
        <LinearGradient id={`rim${uid}`} gradientUnits="userSpaceOnUse" x1="2" y1="21" x2="22" y2="4">
          <Stop offset="0" stopColor={colors.cyan} />
          <Stop offset="0.5" stopColor={colors.accent} />
          <Stop offset="1" stopColor="#e879f9" />
        </LinearGradient>
      </Defs>
      <Path {...line} stroke={DARK} />
      <AnimatedPath {...line} animatedProps={light} stroke={`url(#rim${uid})`} strokeLinecap="round" strokeDasharray={[LIGHT, EDGE - LIGHT]} />
    </Svg>
  );
});

export function RaisedIcon({ icon: Icon, size, color, filled }: { icon: LucideIcon; size: number; color: string; filled?: boolean }) {
  return (
    <View style={{ width: size, height: size }}>
      {filled && <Rim size={size} />}
      <Icon size={size} color={color} fill={filled ? color : 'none'} />
    </View>
  );
}

const styles = StyleSheet.create({
  rim: { position: 'absolute', top: DEPTH, left: 0 },
});
