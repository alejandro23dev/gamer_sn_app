import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  Keyframe,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { DIAGONAL, LETTER, LETTER_LENGTH, LETTER_STROKE, LogoFrame, LogoGradients, NODES, useLogoId } from './Logo';

// El splash nativo muestra solo el hexágono (mismo tamaño y sitio): aquí cobra vida
const SIZE = 220;
const DURATION = 2800;
const DRAW_AT = 150;
const BURST_AT = 1100;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const leave = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 1.18 }], easing: Easing.in(Easing.cubic) },
}).duration(450);

/** Formas de mando que suben flotando por el fondo */
function Floating({ index, width, height }: { index: number; width: number; height: number }) {
  const t = useSharedValue(0);
  const left = ((index * 67 + 13) % 100) / 100;
  const start = ((index * 41 + 7) % 100) / 100;
  const size = 10 + ((index * 5) % 14);
  const color = ['#22d3ee', '#6366f1', '#c084fc'][index % 3];

  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 5000 + (index % 5) * 900, easing: Easing.linear }), -1);
  }, [index, t]);

  const style = useAnimatedStyle(() => {
    const progress = (start + t.value) % 1;
    return {
      opacity: Math.sin(progress * Math.PI) * 0.45,
      transform: [{ translateY: height * (1 - progress) }, { rotate: `${t.value * 360}deg` }],
    };
  });

  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: left * (width - size), width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {index % 3 === 0 && <Path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="none" stroke={color} strokeWidth={2} />}
        {index % 3 === 1 && <Circle cx={12} cy={12} r={9} fill="none" stroke={color} strokeWidth={2.5} />}
        {index % 3 === 2 && <Path d="M12 2l9 5v10l-9 5-9-5V7z" fill="none" stroke={color} strokeWidth={2} />}
      </Svg>
    </Animated.View>
  );
}

/** Onda que sale del logo al completarse la N */
function Wave({ delay, color }: { delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 0.8 * (1 - t.value),
    transform: [{ scale: 0.7 + t.value * 1.8 }],
  }));
  return <Animated.View style={[styles.wave, { borderColor: color }, style]} />;
}

function Spark({ index }: { index: number }) {
  const t = useSharedValue(0);
  const angle = (index / 14) * Math.PI * 2;
  const reach = 130 + (index % 3) * 28;
  useEffect(() => {
    t.value = withDelay(BURST_AT, withTiming(1, { duration: 750, easing: Easing.out(Easing.quad) }));
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1 - t.value,
    transform: [{ translateX: Math.cos(angle) * reach * t.value }, { translateY: Math.sin(angle) * reach * t.value }],
  }));
  return <Animated.View style={[styles.spark, { backgroundColor: index % 2 ? '#22d3ee' : '#e879f9' }, style]} />;
}

function Node({ x, y, order }: { x: number; y: number; order: number }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withDelay(DRAW_AT + 150 + order * 230, withSpring(5.5, { damping: 6, stiffness: 190 }));
  }, [order, r]);
  const props = useAnimatedProps(() => ({ r: Math.max(0, r.value) }));
  return <AnimatedCircle cx={x} cy={y} fill="#fff" animatedProps={props} />;
}

/** La N se dibuja de un trazo y los nodos van encendiéndose */
function Letter() {
  const uid = useLogoId();
  const draw = useSharedValue(0);
  const shine = useSharedValue(0);

  useEffect(() => {
    draw.value = withDelay(DRAW_AT, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) }));
    shine.value = withDelay(BURST_AT, withSequence(withTiming(0.75, { duration: 140 }), withTiming(0.22, { duration: 500 })));
  }, [draw, shine]);

  const line = useAnimatedProps(() => ({
    strokeDashoffset: LETTER_LENGTH * (1 - draw.value),
    opacity: draw.value > 0.01 ? 1 : 0,
  }));
  const flash = useAnimatedProps(() => ({ opacity: shine.value }));

  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
      <LogoGradients uid={uid} />
      <AnimatedPath d={LETTER} stroke={`url(#letter${uid})`} strokeDasharray={[LETTER_LENGTH, LETTER_LENGTH]}
        animatedProps={line} {...LETTER_STROKE} />
      <AnimatedPath d={DIAGONAL} stroke="#fff" animatedProps={flash} {...LETTER_STROKE} />
      {NODES.map(([x, y], i) => <Node key={i} x={x} y={y} order={i} />)}
    </Svg>
  );
}

export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const uid = useLogoId();
  const scale = useSharedValue(1);
  const glow = useSharedValue(0);
  const bar = useSharedValue(0);
  const [minimumElapsed, setMinimumElapsed] = useState(false);

  useEffect(() => {
    scale.value = withDelay(BURST_AT, withSequence(withTiming(1.14, { duration: 160 }), withSpring(1, { damping: 7 })));
    glow.value = withDelay(BURST_AT, withRepeat(withTiming(1, { duration: 900 }), -1, true));
    bar.value = withTiming(1, { duration: DURATION - 200, easing: Easing.inOut(Easing.cubic) });
    const timer = setTimeout(() => setMinimumElapsed(true), DURATION);
    return () => clearTimeout(timer);
  }, [bar, glow, scale]);

  useEffect(() => {
    if (ready && minimumElapsed) onDone();
  }, [ready, minimumElapsed, onDone]);

  const logo = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value * 0.35, transform: [{ scale: 1 + glow.value * 0.12 }] }));
  const progress = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));

  return (
    <Animated.View exiting={leave} style={[StyleSheet.absoluteFill, styles.root]} onLayout={() => SplashScreen.hide()}>
      <Animated.View entering={FadeIn.duration(600)} style={StyleSheet.absoluteFill}>
        <LinearGradient colors={['#05060f', '#141845', '#05060f']} style={StyleSheet.absoluteFill} />
        {Array.from({ length: 16 }, (_, i) => <Floating key={i} index={i} width={width} height={height} />)}
      </Animated.View>

      <View style={styles.center}>
        <Animated.View style={[styles.halo, halo]} />
        <Wave delay={BURST_AT} color="#22d3ee" />
        <Wave delay={BURST_AT + 220} color="#c084fc" />
        {Array.from({ length: 14 }, (_, i) => <Spark key={i} index={i} />)}
        <Animated.View style={[{ width: SIZE, height: SIZE }, logo]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 200 200">
            <LogoGradients uid={uid} />
            <LogoFrame uid={uid} />
          </Svg>
          <Letter />
        </Animated.View>
      </View>

      {/* Los textos van aparte para que el logo quede en el mismo punto que en el splash nativo */}
      <View style={[styles.titles, { top: height / 2 + SIZE / 2 + 18 }]}>
        <View style={styles.word}>
          {'NEXO'.split('').map((letter, i) => (
            <Animated.Text key={i} style={styles.title}
              entering={FadeInDown.delay(BURST_AT - 200 + i * 90).springify().damping(11)}>
              {letter}
            </Animated.Text>
          ))}
        </View>
        <Animated.Text entering={FadeIn.delay(BURST_AT + 250).duration(500)} style={styles.gamer}>GAMER</Animated.Text>
        <Animated.View entering={FadeIn.delay(BURST_AT + 450).duration(500)} style={styles.footer}>
          <Text style={styles.subtitle}>CONECTA · JUEGA · CHATEA</Text>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, progress]}>
              <LinearGradient colors={['#22d3ee', '#6366f1', '#e879f9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill} />
            </Animated.View>
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 10, backgroundColor: '#05060f' },
  center: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: '#6366f1' },
  wave: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 3 },
  spark: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  titles: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  word: { flexDirection: 'row', gap: 10 },
  title: { color: '#fff', fontSize: 46, fontWeight: '900' },
  gamer: { color: '#7dd3fc', fontSize: 16, fontWeight: '700', letterSpacing: 12, marginLeft: 12 },
  footer: { alignItems: 'center', marginTop: 22 },
  subtitle: { color: '#94a3b8', fontSize: 10, letterSpacing: 4 },
  track: { width: 180, height: 4, borderRadius: 2, backgroundColor: '#ffffff1a', marginTop: 16, overflow: 'hidden' },
  fill: { height: 4, overflow: 'hidden', borderRadius: 2 },
});
