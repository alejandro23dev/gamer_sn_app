// Arranque animado: los dos amigos se separan un poco y se juntan de golpe, aparece el nombre y se carga la barra
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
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
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { LogoFriend, useLogoId } from './Logo';
import { Text } from './Text';
import { FONT } from '@/lib/font';
import { tr } from '@/lib/i18n';

// El splash nativo muestra el mismo logo, al mismo tamaño y en el mismo sitio: aquí cobra vida
const SIZE = 200;
/** Lo que dura: lo justo para que se entienda la animación, que se reparte dentro. No espera a nada más */
const DURATION = 1200;
/** Cuándo se juntan, lo que tardan en separarse antes y cuánto */
const JOIN_AT = 230;
const APART_MS = 200;
const APART = 16;
const BAR = 180;
/** La onda sale de donde se juntan */
const JOIN = { x: 100, y: 113 };
const ORIGIN = `${JOIN.x}px ${JOIN.y}px`;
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

/** La onda del choque */
function Echo({ delay, color }: { delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 550, easing: Easing.out(Easing.cubic) }));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 0.9 * (1 - t.value),
    transform: [{ scale: 1 + t.value * 4 }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, style]}>
      <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200">
        <Circle cx={JOIN.x} cy={JOIN.y} r={24} fill="none" stroke={color} strokeWidth={1.5} />
      </Svg>
    </Animated.View>
  );
}

export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const { height } = useWindowDimensions();
  const uid = useLogoId();
  const scale = useSharedValue(1);
  const apart = useSharedValue(0);
  const glow = useSharedValue(0);
  const bar = useSharedValue(0);

  useEffect(() => {
    // cogen carrerilla, chocan y el golpe los hace rebotar juntos
    apart.value = withDelay(JOIN_AT - APART_MS, withSequence(
      withTiming(1, { duration: APART_MS * 0.6, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: APART_MS * 0.4, easing: Easing.in(Easing.quad) }),
    ));
    scale.value = withDelay(JOIN_AT,
      withSequence(withTiming(1.12, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 260 })));
    glow.value = withDelay(JOIN_AT,
      withSequence(withTiming(1, { duration: 200 }), withRepeat(withTiming(0.55, { duration: 800 }), -1, true)));
    bar.value = withDelay(JOIN_AT, withTiming(1, { duration: DURATION - JOIN_AT - 100, easing: Easing.inOut(Easing.quad) }));
    const timer = setTimeout(onDone, DURATION);
    return () => clearTimeout(timer);
  }, [apart, bar, glow, scale, onDone]);

  const logo = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -APART * apart.value }, { rotate: `${-6 * apart.value}deg` }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: APART * apart.value }, { rotate: `${6 * apart.value}deg` }] }));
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
          <Echo delay={JOIN_AT} color="#22d3ee" />
          <Echo delay={JOIN_AT + 100} color="#e879f9" />
          <Animated.View style={[StyleSheet.absoluteFill, left]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoFriend side="left" uid={uid} /></Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, right]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoFriend side="right" uid={uid} /></Svg>
          </Animated.View>
        </Animated.View>
      </View>

      {/* Los textos van aparte para que el logo quede en el mismo punto que en el splash nativo */}
      <View style={[styles.titles, { top: height / 2 + SIZE / 2 + 14 }]}>
        <View style={styles.word}>
          {'PLAYERS'.split('').map((letter, i) => (
            <Animated.Text key={i} style={styles.title}
              entering={FadeInDown.delay(JOIN_AT + 40 + i * 35).springify().damping(14).stiffness(200)}>
              {letter}
            </Animated.Text>
          ))}
        </View>
        <Animated.View entering={FadeIn.delay(JOIN_AT + 120).duration(250)} style={styles.footer}>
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
