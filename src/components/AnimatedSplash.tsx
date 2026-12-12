// Arranque animado: se "pulsa" el play de la P, salen los botones del mando y se carga la barra
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Stop } from 'react-native-svg';

import { BUTTONS, LogoLetter, PLAY, PLAY_CENTER, useLogoId } from './Logo';

// El splash nativo muestra la misma P, al mismo tamaño y en el mismo sitio: aquí cobra vida
const SIZE = 200;
const DURATION = 2800;
const PRESS_AT = 500;
const SEGMENTS = 14;
const ORIGIN = `${PLAY_CENTER.x}px ${PLAY_CENTER.y}px`;

const leave = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 1.3 }], easing: Easing.in(Easing.cubic) },
}).duration(450);

/** Línea horizontal del suelo que se acerca: cada una ocupa el sitio de la siguiente */
function FloorLine({ index, t, top, depth }: { index: number; t: SharedValue<number>; top: number; depth: number }) {
  const style = useAnimatedStyle(() => {
    const p = (index + t.value) / 8;
    return { opacity: p, transform: [{ translateY: top + depth * p * p }] };
  });
  return <Animated.View style={[styles.floorLine, style]} />;
}

/** Suelo de neón en perspectiva, como en los juegos arcade */
function Floor({ width, height }: { width: number; height: number }) {
  const top = height * 0.68;
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 650, easing: Easing.linear }), -1);
  }, [t]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.floor]}>
      <Svg width={width} height={height}>
        {Array.from({ length: 17 }, (_, i) => (
          <Line key={i} stroke="#22d3ee" strokeOpacity={0.35} strokeWidth={1}
            x1={width / 2 + (i - 8) * width * 0.04} y1={top} x2={width / 2 + (i - 8) * width * 0.3} y2={height} />
        ))}
      </Svg>
      {Array.from({ length: 8 }, (_, i) => (
        <FloorLine key={i} index={i} t={t} top={top} depth={height - top} />
      ))}
    </View>
  );
}

/** Eco del triángulo al pulsarlo */
function Echo({ delay, color }: { delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) }));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 0.9 * (1 - t.value),
    transform: [{ scale: 1 + t.value * 5 }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, style]}>
      <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200">
        <Path d={PLAY} fill="none" stroke={color} strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

/** Botón del mando que salta a su sitio */
function PadButton({ x, y, color, order }: { x: number; y: number; color: string; order: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(PRESS_AT + 200 + order * 110, withSpring(1, { damping: 9, stiffness: 220 }));
  }, [order, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0, t.value) }] }));
  return <Animated.View style={[styles.button, { left: x - 6, top: y - 6, backgroundColor: color }, style]} />;
}

/** Un tramo de la barra de carga, como la de experiencia de un juego */
function Segment({ index, bar }: { index: number; bar: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: bar.value * SEGMENTS > index ? 1 : 0.15 }));
  const color = index < 5 ? '#22d3ee' : index < 10 ? '#6366f1' : '#e879f9';
  return <Animated.View style={[styles.segment, { backgroundColor: color }, style]} />;
}

export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const uid = useLogoId();
  const scale = useSharedValue(1);
  const play = useSharedValue(1);
  const glow = useSharedValue(0);
  const bar = useSharedValue(0);
  const [minimumElapsed, setMinimumElapsed] = useState(false);

  useEffect(() => {
    // se encoge como un botón pulsado y rebota
    scale.value = withDelay(PRESS_AT - 220,
      withSequence(withTiming(0.84, { duration: 220 }), withSpring(1, { damping: 7, stiffness: 180 })));
    play.value = withDelay(PRESS_AT,
      withSequence(withTiming(1.45, { duration: 130 }), withSpring(1, { damping: 8 })));
    glow.value = withDelay(PRESS_AT,
      withSequence(withTiming(1, { duration: 200 }), withRepeat(withTiming(0.55, { duration: 800 }), -1, true)));
    bar.value = withDelay(PRESS_AT, withTiming(1, { duration: DURATION - PRESS_AT - 200, easing: Easing.inOut(Easing.quad) }));
    const timer = setTimeout(() => setMinimumElapsed(true), DURATION);
    return () => clearTimeout(timer);
  }, [bar, glow, play, scale]);

  useEffect(() => {
    if (ready && minimumElapsed) onDone();
  }, [ready, minimumElapsed, onDone]);

  const logo = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const triangle = useAnimatedStyle(() => ({ transform: [{ scale: play.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <Animated.View exiting={leave} style={[StyleSheet.absoluteFill, styles.root]} onLayout={() => SplashScreen.hide()}>
      <Animated.View entering={FadeIn.duration(600)} style={StyleSheet.absoluteFill}>
        <LinearGradient colors={['#05060f', '#161048', '#05060f']} style={StyleSheet.absoluteFill} />
        <Floor width={width} height={height} />
      </Animated.View>

      <View style={styles.center}>
        <Animated.View style={[styles.halo, halo]}>
          <Svg width={SIZE * 2} height={SIZE * 2}>
            <Defs>
              <RadialGradient id={`glow${uid}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#7c3aed" stopOpacity="0.6" />
                <Stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx={SIZE} cy={SIZE} r={SIZE} fill={`url(#glow${uid})`} />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ width: SIZE, height: SIZE }, logo]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200">
            <LogoLetter uid={uid} />
          </Svg>
          <Echo delay={PRESS_AT} color="#22d3ee" />
          <Echo delay={PRESS_AT + 160} color="#e879f9" />
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, triangle]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200">
              <Path d={PLAY} fill="#fff" />
            </Svg>
          </Animated.View>
          {BUTTONS.map((b, i) => <PadButton key={b.color} {...b} order={i} />)}
        </Animated.View>
      </View>

      {/* Los textos van aparte para que el logo quede en el mismo punto que en el splash nativo */}
      <View style={[styles.titles, { top: height / 2 + SIZE / 2 + 14 }]}>
        <View style={styles.word}>
          {'PLAYERS'.split('').map((letter, i) => (
            <Animated.Text key={i} style={styles.title}
              entering={FadeInDown.delay(PRESS_AT + 250 + i * 70).springify().damping(11)}>
              {letter}
            </Animated.Text>
          ))}
        </View>
        <Animated.View entering={FadeIn.delay(PRESS_AT + 700).duration(500)} style={styles.footer}>
          <Text style={styles.subtitle}>CONECTA · JUEGA · CHATEA</Text>
          <View style={styles.bar}>
            {Array.from({ length: SEGMENTS }, (_, i) => <Segment key={i} index={i} bar={bar} />)}
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 10, backgroundColor: '#05060f' },
  floor: { overflow: 'hidden' },
  floorLine: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: '#22d3ee59' },
  center: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: SIZE * 2, height: SIZE * 2 },
  button: { position: 'absolute', width: 12, height: 12, borderRadius: 6 },
  titles: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  word: { flexDirection: 'row', gap: 6 },
  title: { color: '#fff', fontSize: 40, fontWeight: '900' },
  footer: { alignItems: 'center', marginTop: 12 },
  subtitle: { color: '#94a3b8', fontSize: 10, letterSpacing: 4 },
  bar: { flexDirection: 'row', gap: 3, marginTop: 18 },
  segment: { width: 10, height: 6, borderRadius: 1.5 },
});
