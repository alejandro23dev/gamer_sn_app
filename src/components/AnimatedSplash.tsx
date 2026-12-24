// Arranque animado: se "pulsa" el play de la P, aparece el nombre y se carga la barra
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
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
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { LogoLetter, PLAY, PLAY_CENTER, useLogoId } from './Logo';
import { Text } from './Text';
import { FONT } from '@/lib/font';
import { tr } from '@/lib/i18n';

// El splash nativo muestra la misma P, al mismo tamaño y en el mismo sitio: aquí cobra vida
const SIZE = 200;
/** Lo mínimo que se ve: lo justo para que se entienda la animación. Todo lo demás se reparte dentro */
const DURATION = 1200;
const PRESS_AT = 150;
const PRESS_MS = 120;
const BAR = 180;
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
}).duration(300);

/** Eco del triángulo al pulsarlo */
function Echo({ delay, color }: { delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 550, easing: Easing.out(Easing.cubic) }));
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
    scale.value = withDelay(PRESS_AT - PRESS_MS,
      withSequence(withTiming(0.84, { duration: PRESS_MS }), withSpring(1, { damping: 9, stiffness: 260 })));
    play.value = withDelay(PRESS_AT,
      withSequence(withTiming(1.45, { duration: 100 }), withSpring(1, { damping: 10, stiffness: 220 })));
    glow.value = withDelay(PRESS_AT,
      withSequence(withTiming(1, { duration: 200 }), withRepeat(withTiming(0.55, { duration: 800 }), -1, true)));
    bar.value = withDelay(PRESS_AT, withTiming(1, { duration: DURATION - PRESS_AT - 100, easing: Easing.inOut(Easing.quad) }));
    const timer = setTimeout(() => setMinimumElapsed(true), DURATION);
    return () => clearTimeout(timer);
  }, [bar, glow, play, scale]);

  useEffect(() => {
    if (ready && minimumElapsed) onDone();
  }, [ready, minimumElapsed, onDone]);

  const logo = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const triangle = useAnimatedStyle(() => ({ transform: [{ scale: play.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));
  const fill = useAnimatedStyle(() => ({ width: BAR * bar.value }));

  return (
    <Animated.View exiting={leave} style={[StyleSheet.absoluteFill, styles.root]} onLayout={() => SplashScreen.hide()}>
      <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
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
          <Echo delay={PRESS_AT + 100} color="#e879f9" />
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
              entering={FadeInDown.delay(PRESS_AT + 60 + i * 35).springify().damping(14).stiffness(200)}>
              {letter}
            </Animated.Text>
          ))}
        </View>
        <Animated.View entering={FadeIn.delay(PRESS_AT + 150).duration(250)} style={styles.footer}>
          <Text style={styles.subtitle}>{tr('CONECTA · JUEGA · CHATEA')}</Text>
          <View style={styles.bar}>
            {/* el degradado mide siempre la barra entera: al llenarse se van descubriendo sus colores */}
            <Animated.View style={[styles.fill, fill]}>
              <LinearGradient colors={['#22d3ee', '#6366f1', '#e879f9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={styles.colors} />
            </Animated.View>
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
  title: { color: '#fff', fontFamily: FONT, fontSize: 40, fontWeight: '900' },
  footer: { alignItems: 'center', marginTop: 12 },
  subtitle: { color: '#94a3b8', fontSize: 10, letterSpacing: 4 },
  bar: { width: BAR, height: 6, borderRadius: 3, marginTop: 18, backgroundColor: '#ffffff1f', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, overflow: 'hidden' },
  colors: { width: BAR, height: 6 },
  version: { color: '#64748b', fontSize: 11, letterSpacing: 1, marginTop: 10 },
});
