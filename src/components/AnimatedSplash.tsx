// Arranque animado: los dos amigos cogen carrerilla, chocan y se funden en un solo mando. Del golpe sale una onda por detrás de ellos; luego aparece el nombre y se
// carga la barra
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
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { LogoFriend, LogoSeam, useLogoId } from './Logo';
import { Text } from './Text';
import { FONT } from '@/lib/font';
import { tr } from '@/lib/i18n';

// El splash nativo muestra el mismo logo, al mismo tamaño y en el mismo sitio: aquí cobra vida
const SIZE = 200;
/** Lo que dura: lo justo para que se entienda la animación, que se reparte dentro. No espera a nada más */
const DURATION = 1350;
/** Cuándo chocan (poco más o menos: el golpe lo da el choque mismo, no el reloj), lo que tardan en separarse antes y cuánto */
const JOIN_AT = 340;
const APART_MS = 300;
const APART = 36;
const BAR = 180;
/** La onda sale de donde chocan */
const JOIN = { x: 100, y: 113 };
/** Lo que mide dibujada; al crecer se agranda */
const WAVE = 360;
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

/** Una onda del golpe: un anillo de luz que crece hasta salirse de la pantalla */
function Wave({ id, t, reach, strength, color }: {
  id: string;
  /** 0 = aún no ha salido, 1 = ya se fue */
  t: SharedValue<number>;
  /** cuánto llega a crecer */
  reach: number;
  strength: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : strength * (1 - t.value),
    transform: [{ scale: 0.2 + t.value * (reach - 0.2) }],
  }));
  return (
    <Animated.View style={[styles.wave, style]}>
      <Svg width={WAVE} height={WAVE}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0.5" stopColor={color} stopOpacity="0" />
            <Stop offset="0.84" stopColor={color} stopOpacity="0.45" />
            <Stop offset="0.93" stopColor="#fff" stopOpacity="1" />
            <Stop offset="0.96" stopColor={color} stopOpacity="0.8" />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={WAVE / 2} cy={WAVE / 2} r={WAVE / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** El fogonazo del momento justo del golpe */
function Flash({ id, t }: { id: string; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: t.value === 0 ? 0 : 1 - t.value, transform: [{ scale: 0.5 + t.value * 0.9 }] }));
  return (
    <Animated.View style={[styles.wave, style]}>
      <Svg width={WAVE} height={WAVE}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#fff" stopOpacity="1" />
            <Stop offset="0.35" stopColor="#c4b5fd" stopOpacity="0.7" />
            <Stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={WAVE / 2} cy={WAVE / 2} r={WAVE / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const uid = useLogoId();
  const scale = useSharedValue(1);
  const apart = useSharedValue(0);
  const joined = useSharedValue(0);
  const spark = useSharedValue(0);
  const shake = useSharedValue(0);
  const glow = useSharedValue(0);
  const flash = useSharedValue(0);
  const wave1 = useSharedValue(0);
  const wave2 = useSharedValue(0);
  const bar = useSharedValue(0);

  useEffect(() => {
    // Todo lo del golpe sale del choque y no de su propio reloj: cada tramo de una secuencia empieza un
    // fotograma después del anterior, y en un móvil lento la onda salía con las mitades aún separadas
    const crash = () => {
      'worklet';
      joined.value = 1;
      // la unión sale al rojo vivo y se enfría
      spark.value = 1;
      spark.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) });
      flash.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) });
      wave1.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) });
      wave2.value = withDelay(90, withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) }));
      // el golpe lo sacude todo
      shake.value = withSequence(
        withTiming(9, { duration: 38 }), withTiming(-8, { duration: 38 }), withTiming(6, { duration: 38 }),
        withTiming(-4, { duration: 38 }), withTiming(2, { duration: 38 }), withTiming(0, { duration: 38 }),
      );
      scale.value = withSequence(withTiming(1.2, { duration: 80, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 8, stiffness: 240 }));
      glow.value = withSequence(withTiming(1, { duration: 200 }), withRepeat(withTiming(0.55, { duration: 800 }), -1, true));
    };
    // cogen carrerilla, chocan, se aprietan un instante y ya no se separan
    apart.value = withDelay(JOIN_AT - APART_MS, withSequence(
      withTiming(1, { duration: APART_MS * 0.68, easing: Easing.out(Easing.cubic) }),
      withTiming(0, { duration: APART_MS * 0.32, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) crash();
      }),
      withTiming(-0.09, { duration: 50 }),
      withTiming(0, { duration: 130 }),
    ));
    bar.value = withDelay(JOIN_AT, withTiming(1, { duration: DURATION - JOIN_AT - 100, easing: Easing.inOut(Easing.quad) }));
    const timer = setTimeout(onDone, DURATION);
    return () => clearTimeout(timer);
  }, [apart, bar, flash, glow, joined, scale, shake, spark, wave1, wave2, onDone]);

  const logo = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -APART * apart.value }, { rotate: `${-10 * apart.value}deg` }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: APART * apart.value }, { rotate: `${10 * apart.value}deg` }] }));
  const seam = useAnimatedStyle(() => ({ opacity: joined.value }));
  const hot = useAnimatedStyle(() => ({ opacity: spark.value }));
  const hit = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { translateY: shake.value * -0.5 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));
  const fill = useAnimatedStyle(() => ({ width: BAR * bar.value }));

  return (
    <Animated.View exiting={leave} style={[StyleSheet.absoluteFill, styles.root]} onLayout={() => SplashScreen.hide()}>
      <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
        <LinearGradient colors={['#05060f', '#161048', '#05060f']} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <Animated.View style={[styles.center, hit]}>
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
        {/* detrás de ellos: el fogonazo y las ondas, hasta más allá de las esquinas */}
        <Flash id={`flash${uid}`} t={flash} />
        <Wave id={`wave1${uid}`} t={wave1} reach={(Math.hypot(width, height) / WAVE) * 1.15} strength={1} color="#22d3ee" />
        <Wave id={`wave2${uid}`} t={wave2} reach={(Math.hypot(width, height) / WAVE) * 0.8} strength={0.7} color="#e879f9" />
        <Animated.View style={[{ width: SIZE, height: SIZE }, logo]}>
          <Animated.View style={[StyleSheet.absoluteFill, seam]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoSeam uid={uid} /></Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, left]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoFriend side="left" uid={uid} /></Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, right]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoFriend side="right" uid={uid} /></Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, hot]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200"><LogoSeam uid={`hot${uid}`} color="#fff" /></Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>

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
  wave: { position: 'absolute', left: JOIN.x - WAVE / 2, top: JOIN.y - WAVE / 2, width: WAVE, height: WAVE },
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
