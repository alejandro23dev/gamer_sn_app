// Arranque animado: se "pulsa" el play de la P, aparece el nombre y se carga la barra
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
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
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { LogoLetter, PLAY, PLAY_CENTER, useLogoId } from './Logo';
import { tr } from '@/lib/i18n';

// El splash nativo muestra la misma P, al mismo tamaño y en el mismo sitio: aquí cobra vida
const SIZE = 200;
const DURATION = 2800;
const PRESS_AT = 500;
const SEGMENTS = 14;
const ORIGIN = `${PLAY_CENTER.x}px ${PLAY_CENTER.y}px`;
// En Expo Go, nativeApplicationVersion es la de Expo Go (58.x), no la de esta app: ahí manda app.json.
// Lo mismo en la compilación de desarrollo, que se reconoce igual. En una compilada (tiendas, preview)
// es la instalada en el teléfono; en la web no existe y también se toma la de app.json.
const VERSION = Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ? (Constants.expoConfig?.version ?? Application.nativeApplicationVersion)
  : (Application.nativeApplicationVersion ?? Constants.expoConfig?.version);

const leave = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 1.3 }], easing: Easing.in(Easing.cubic) },
}).duration(450);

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

/** Un tramo de la barra de carga, como la de experiencia de un juego */
function Segment({ index, bar }: { index: number; bar: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: bar.value * SEGMENTS > index ? 1 : 0.15 }));
  const color = index < 5 ? '#22d3ee' : index < 10 ? '#6366f1' : '#e879f9';
  return <Animated.View style={[styles.segment, { backgroundColor: color }, style]} />;
}

export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { height } = useWindowDimensions();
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
          <Text style={styles.subtitle}>{tr('CONECTA · JUEGA · CHATEA')}</Text>
          <View style={styles.bar}>
            {Array.from({ length: SEGMENTS }, (_, i) => <Segment key={i} index={i} bar={bar} />)}
          </View>
          {VERSION && <Text style={styles.version}>v{VERSION}</Text>}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 10, backgroundColor: '#05060f' },
  center: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: SIZE * 2, height: SIZE * 2 },
  titles: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  word: { flexDirection: 'row', gap: 6 },
  title: { color: '#fff', fontSize: 40, fontWeight: '900' },
  footer: { alignItems: 'center', marginTop: 12 },
  subtitle: { color: '#94a3b8', fontSize: 10, letterSpacing: 4 },
  bar: { flexDirection: 'row', gap: 3, marginTop: 18 },
  segment: { width: 10, height: 6, borderRadius: 1.5 },
  version: { color: '#64748b', fontSize: 11, letterSpacing: 1, marginTop: 10 },
});
