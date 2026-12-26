// La ventana que se ve mientras se publica: tapa la pantalla para que no se toque nada a medias. El botón de «play» del
// logo, con una luz que recorre su borde.
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, ZoomIn, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

import { PlayLoader } from './PlayLoader';
import { PublishRules } from './PublishRules';
import { Text } from './Text';
import { Pressy } from './ui';
import { tr } from '@/lib/i18n';
import type { PublishStep } from '@/lib/posts';
import { colors } from '@/lib/theme';
import { useWindow } from '@/lib/windows';

/** Hasta dónde se acerca la barra al trozo que se está subiendo, y lo que tarda: el hosting solo contesta al recibirlo entero */
const CREEP = 0.85;
const CREEP_MS = 8000;

/** Por dónde va un video. Mientras se prepara no se sabe cuánto falta: una luz va y viene */
function ProgressBar({ step }: { step: PublishStep }) {
  const upload = step.step === 'upload';
  const done = upload ? step.done : 0;
  const next = upload ? step.next : 0;
  const fill = useSharedValue(0);
  const slide = useSharedValue(0);
  useEffect(() => {
    if (upload) return;
    slide.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(slide);
  }, [upload, slide]);
  useEffect(() => {
    if (!upload) return;
    const at = Math.max(done, fill.get()); // nunca hacia atrás
    fill.set(withSequence(
      withTiming(at, { duration: 350 }),
      withTiming(Math.max(at, done + (next - done) * CREEP), { duration: CREEP_MS, easing: Easing.out(Easing.quad) }),
    ));
  }, [upload, done, next, fill]);
  const bar = useAnimatedStyle(() => (upload
    ? { left: 0, width: `${fill.get() * 100}%` }
    : { left: `${slide.get() * 65}%`, width: '35%' }));
  return (
    <View className="mt-2 h-2 w-[200px] overflow-hidden rounded-full bg-white/10">
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, borderRadius: 4, overflow: 'hidden' }, bar]}>
        <LinearGradient colors={[colors.accent, colors.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

/**
 * `step`: por dónde va, si se sabe (un video tarda). `onCancel`: con él sale el botón de cancelar. `rules`: aún no se publica, primero hay que
 * aceptar las normas. Es la misma ventana porque iOS no enseña bien una que se abre mientras se cierra otra
 */
export function Publishing({ visible: busy, step, onCancel, rules }: {
  visible: boolean;
  step?: PublishStep;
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
            accessible accessibilityRole="progressbar" accessibilityLabel={tr('Publicando')} accessibilityLiveRegion="polite"
            accessibilityValue={step?.step === 'upload' ? { min: 0, max: 100, now: Math.round(step.done * 100) }
              : step ? { text: tr('Preparando el video…') } : undefined}>
            <PlayLoader size={120} />
            <Text className="text-lg font-black text-white">{tr('Publicando')}</Text>
            {step && <ProgressBar step={step} />}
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
