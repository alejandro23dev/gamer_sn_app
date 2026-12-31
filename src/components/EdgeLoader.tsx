// La señal de que algo carga: una cinta de colores que da vueltas por todo el borde de la pantalla, por encima de lo que haya. Quien espera algo pone
// <EdgeLoader /> en cualquier sitio; la cinta la dibuja EdgeLoaderHost, una sola vez, en la raíz.
// No es un trazo de SVG animado, como el triángulo de PlayLoader.tsx: Android lo volvería a pintar entero, del tamaño de la pantalla, en cada fotograma. Aquí son
// piezas ya pintadas que solo se mueven o giran.
import { useIsFocused } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeOut, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** Lo que tarda una vuelta */
const LAP = 2400;
/** Qué parte de la vuelta ocupa la cinta */
const LIGHT = 0.4;
/** Lo gruesa que es, con su resplandor, y lo que se separa su centro del borde */
const CORE = 4;
const GLOW = 14;
const INSET = 3;
/** El redondeo de las esquinas: algo más que el de la mayoría de los teléfonos, para que la pantalla no la corte */
const RADIUS = 52;
/** De la esquina de la pantalla a donde empieza el lado recto */
const CORNER = RADIUS + INSET;
const ARC = (Math.PI * RADIUS) / 2;
/** Hasta dónde llega el resplandor hacia dentro */
const THICK = INSET + GLOW / 2;
const TIP = 6;
/** El color de cada esquina, desde la de arriba a la derecha y en el sentido del reloj */
const CORNERS = ['#e879f9', colors.accent, colors.cyan, colors.accent];

type Request = { label: string; strength?: SharedValue<number> };

const listeners = new Set<() => void>();
let requests: Request[] = [];

function change(next: Request[]) {
  requests = next;
  listeners.forEach((listener) => listener());
}

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Mientras está puesto, y se está en su pantalla, se ve la cinta. */
export function EdgeLoader({ label, delay = 0, strength }: {
  /** lo que leen los lectores de pantalla */
  label?: string;
  /** lo que tarda en salir, en milisegundos: si se acaba antes, no se ve un parpadeo */
  delay?: number;
  /** cuánto se ve, de 0 a 1 */
  strength?: SharedValue<number>;
}) {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const request = { label: label ?? tr('Cargando'), strength };
    const timer = setTimeout(() => change([...requests, request]), delay);
    return () => {
      clearTimeout(timer);
      if (requests.includes(request)) change(requests.filter((r) => r !== request));
    };
  }, [focused, label, delay, strength]);
  return null;
}

/** Lo que lleva recorrido la punta desde `from`, dando la vuelta */
function since(head: number, from: number, lap: number) {
  'worklet';
  return (((head - from) % lap) + lap) % lap;
}

/** Un lado recto y la esquina en la que acaba, como si fuera el de arriba */
function Side({ index, turn, from, lap, length, width, height }: {
  index: number;
  turn: SharedValue<number>;
  /** dónde empieza dentro de la vuelta */
  from: number;
  lap: number;
  length: number;
  /** los de la pantalla */
  width: number;
  height: number;
}) {
  const light = lap * LIGHT;
  const long = index % 2 ? height : width;
  const high = index % 2 ? width : height;
  const ends = [CORNERS[(index + 3) % 4], CORNERS[index]] as const;
  const ring = 2 * (RADIUS + GLOW / 2);
  const middle = ring / 2;
  const half = `M${middle} ${middle + RADIUS}A${RADIUS} ${RADIUS} 0 0 1 ${middle} ${middle - RADIUS}`;

  // los colores no se mueven: lo que pasa por encima es la ventana que los deja ver
  const pane = useAnimatedStyle(() => ({ transform: [{ translateX: since(turn.get() * lap, from, lap) - light }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: light - since(turn.get() * lap, from, lap) }] }));
  // media vuelta de color que entra en la esquina, la llena y sale
  const spin = useAnimatedStyle(() => {
    const at = since(turn.get() * lap, from + length, lap);
    return {
      // ya ha salido: su canto dejaría una raya en el borde de la esquina
      opacity: at < light + ARC ? 1 : 0,
      transform: [{ rotate: `${interpolate(at, [0, ARC, light, light + ARC], [0, 90, 180, 270], 'clamp')}deg` }],
    };
  });

  return (
    <View style={{
      position: 'absolute', width: long, height: high, left: (width - long) / 2, top: (height - high) / 2,
      transform: [{ rotate: `${index * 90}deg` }],
    }}>
      <View style={[styles.cut, { left: CORNER, width: length, height: THICK }]}>
        <Animated.View style={[{ width: light, height: THICK, overflow: 'hidden' }, pane]}>
          <Animated.View style={[{ width: length, height: THICK }, still]}>
            <LinearGradient colors={ends} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.glow} />
            <LinearGradient colors={ends} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.core} />
          </Animated.View>
        </Animated.View>
      </View>
      <View style={[styles.cut, { left: CORNER + length, width: CORNER, height: CORNER }]}>
        <Animated.View style={[{ position: 'absolute', left: -middle, top: CORNER - middle, width: ring, height: ring }, spin]}>
          <Svg width={ring} height={ring}>
            <Path d={half} fill="none" stroke={CORNERS[index]} strokeOpacity={0.3} strokeWidth={GLOW} />
            <Path d={half} fill="none" stroke={CORNERS[index]} strokeWidth={CORE} />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

/** La punta blanca que va delante */
function Tip({ turn, lap, width, height }: { turn: SharedValue<number>; lap: number; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    let left = turn.get() * lap;
    let side = 0;
    let length = width - 2 * CORNER;
    while (side < 3 && left >= length + ARC) {
      left -= length + ARC;
      side++;
      length = (side % 2 ? height : width) - 2 * CORNER;
    }
    // en su lado, como si fuera el de arriba y desde el centro de la pantalla
    const angle = Math.max(0, left - length) / RADIUS;
    let x = Math.min(left, length) - length / 2 + RADIUS * Math.sin(angle);
    let y = CORNER - RADIUS * Math.cos(angle) - (side % 2 ? width : height) / 2;
    for (let i = 0; i < side; i++) [x, y] = [-y, x];
    return { transform: [{ translateX: width / 2 + x - TIP / 2 }, { translateY: height / 2 + y - TIP / 2 }] };
  });
  return <Animated.View style={[styles.tip, style]} />;
}

function Ribbon({ width, height, strength }: { width: number; height: number; strength?: SharedValue<number> }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: LAP, easing: Easing.linear }), -1));
  }, [turn]);
  const seen = useAnimatedStyle(() => ({ opacity: strength ? strength.get() : 1 }));
  const across = width - 2 * CORNER;
  const down = height - 2 * CORNER;
  const lap = 2 * (across + down) + 4 * ARC;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, seen]}>
      <View style={styles.rail} />
      {[0, across + ARC, across + down + 2 * ARC, 2 * across + down + 3 * ARC].map((from, i) => (
        <Side key={i} index={i} turn={turn} from={from} lap={lap} length={i % 2 ? down : across} width={width} height={height} />
      ))}
      <Tip turn={turn} lap={lap} width={width} height={height} />
    </Animated.View>
  );
}

/** Se monta una sola vez en la raíz */
export function EdgeLoaderHost() {
  const request = useSyncExternalStore(listen, () => requests.at(-1), () => undefined);
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View style={[StyleSheet.absoluteFill, styles.host]}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {request && size.width > 0 && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(220)} style={StyleSheet.absoluteFill}>
          <Ribbon {...size} strength={request.strength} />
          {/* solo una tira: si ocupara la pantalla, los lectores no llegarían a lo de debajo */}
          <View style={styles.spoken} accessible accessibilityRole="progressbar" accessibilityLabel={request.label} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { pointerEvents: 'none', overflow: 'hidden' },
  cut: { position: 'absolute', top: 0, overflow: 'hidden' },
  core: { position: 'absolute', left: 0, right: 0, top: INSET - CORE / 2, height: CORE },
  glow: { position: 'absolute', left: 0, right: 0, top: INSET - GLOW / 2, height: GLOW, opacity: 0.3 },
  rail: {
    position: 'absolute', left: INSET - CORE / 2, right: INSET - CORE / 2, top: INSET - CORE / 2, bottom: INSET - CORE / 2,
    borderWidth: CORE, borderRadius: RADIUS + CORE / 2, borderColor: '#ffffff1a',
  },
  tip: {
    position: 'absolute', left: 0, top: 0, width: TIP, height: TIP, borderRadius: TIP / 2, backgroundColor: '#fff',
    boxShadow: '0 0 8px 2px rgba(255, 255, 255, 0.55)',
  },
  spoken: { position: 'absolute', left: 0, right: 0, top: 0, height: THICK },
});
