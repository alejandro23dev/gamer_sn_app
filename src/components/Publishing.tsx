// La ventana que se ve mientras se publica: tapa la pantalla para que no se toque nada a medias. El botón de «play» del
// logo, con una luz que recorre su borde.
import { useEffect } from 'react';
import { Modal, View } from 'react-native';
import Animated, { Easing, ZoomIn, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { PLAY, useLogoId } from './Logo';
import { PublishRules } from './PublishRules';
import { Text } from './Text';
import { Pressy } from './ui';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { useWindow } from '@/lib/windows';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Lo que mide el borde del triángulo (PLAY) */
const EDGE = 127.6;
/** Lo que ocupa la luz, y la punta blanca que va delante */
const LIGHT = 52;
const TIP = 5;

function PlayLoader({ size }: { size: number }) {
  const uid = useLogoId();
  // de EDGE a 0 es una vuelta entera: al repetirse no se nota el salto
  const offset = useSharedValue(EDGE);
  useEffect(() => {
    offset.set(withRepeat(withTiming(0, { duration: 1500, easing: Easing.linear }), -1));
  }, [offset]);
  const light = useAnimatedProps(() => ({ strokeDashoffset: offset.get() }));
  const tip = useAnimatedProps(() => ({ strokeDashoffset: offset.get() + EDGE - (LIGHT - TIP) }));
  const line = { d: PLAY, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const dash = [LIGHT, EDGE - LIGHT];

  return (
    <Svg width={size} height={size} viewBox="72 50 64 64">
      <Defs>
        <LinearGradient id={`edge${uid}`} gradientUnits="userSpaceOnUse" x1="85" y1="105" x2="123" y2="61">
          <Stop offset="0" stopColor={colors.cyan} />
          <Stop offset="0.5" stopColor={colors.accent} />
          <Stop offset="1" stopColor="#e879f9" />
        </LinearGradient>
      </Defs>
      <Path d={PLAY} fill={`url(#edge${uid})`} fillOpacity={0.14} />
      <Path {...line} stroke="#fff" strokeOpacity={0.1} strokeWidth={3} />
      {/* el resplandor, la luz y su punta */}
      <AnimatedPath {...line} animatedProps={light} stroke={`url(#edge${uid})`} strokeOpacity={0.28} strokeWidth={9} strokeDasharray={dash} />
      <AnimatedPath {...line} animatedProps={light} stroke={`url(#edge${uid})`} strokeWidth={3.6} strokeDasharray={dash} />
      <AnimatedPath {...line} animatedProps={tip} stroke="#fff" strokeWidth={3} strokeDasharray={[TIP, EDGE - TIP]} />
    </Svg>
  );
}

/**
 * `detail`: por dónde va (un video tarda). `onCancel`: con él sale el botón de cancelar. `rules`: aún no se publica, primero hay que
 * aceptar las normas. Es la misma ventana porque iOS no enseña bien una que se abre mientras se cierra otra
 */
export function Publishing({ visible: busy, detail, onCancel, rules }: {
  visible: boolean;
  detail?: string | null;
  onCancel?: () => void;
  rules?: { onAccept: () => void; onCancel: () => void };
}) {
  const visible = busy || !!rules;
  useWindow(visible);
  return (
    // el botón de atrás no la cierra: se está publicando
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => rules?.onCancel()}>
      <View className="flex-1 items-center justify-center bg-black/75 px-6">
        {rules ? <PublishRules {...rules} /> : <Animated.View entering={ZoomIn.duration(220)}>
          <View className="items-center gap-2 rounded-[28px] border border-white/10 bg-panel px-12 pb-7 pt-6"
            accessible accessibilityRole="progressbar" accessibilityLabel={tr('Publicando')} accessibilityLiveRegion="polite">
            <PlayLoader size={120} />
            <Text className="text-lg font-black text-white">{tr('Publicando')}</Text>
            {/* ancho fijo: que la ventana no baile al cambiar el porcentaje */}
            {!!detail && <Text className="w-[200px] text-center text-sm text-slate-300">{detail}</Text>}
          </View>
          {!!onCancel && (
            <Pressy label={tr('Cancelar')} onPress={onCancel} className="mt-4 h-11 items-center justify-center rounded-full bg-white/10">
              <Text className="text-base font-bold text-white">{tr('Cancelar')}</Text>
            </Pressy>
          )}
        </Animated.View>}
      </View>
    </Modal>
  );
}
