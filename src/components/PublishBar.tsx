// Por dónde va lo que se está publicando: una franja encima de la barra de pestañas, que no impide usar la app. Si falla o se para, trae los
// botones para reintentarlo, cambiarlo o descartarlo. Quien publica es lib/publishing.ts.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { CircleAlert, Pause, PenLine, RotateCcw, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeInDown, FadeOutDown, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

import { showDialog } from './Dialog';
import { PlayLoader } from './PlayLoader';
import { Text } from './Text';
import { Pressy } from './ui';
import { tr, type TextKey } from '@/lib/i18n';
import type { PublishStep } from '@/lib/posts';
import {
  discardPublishing, editPublishing, retryPublishing, stopPublishing, usePublishing, writing, type Publishing, type PublishKind,
} from '@/lib/publishing';
import { colors } from '@/lib/theme';

/** Lo que mide en marcha y parada, y lo que la separa de la barra de pestañas */
const RUNNING = 66;
const STOPPED = 122;
const GAP = 8;

/** Lo que ocupa ahora encima de la barra de pestañas */
export function usePublishSpace() {
  const publishing = usePublishing();
  return publishing ? (publishing.running ? RUNNING : STOPPED) + GAP : 0;
}

const TITLES: Record<PublishKind, { running: TextKey; failed: TextKey }> = {
  video: { running: 'Publicando tu video…', failed: 'No se pudo publicar tu video' },
  photo: { running: 'Publicando tu foto…', failed: 'No se pudo publicar tu foto' },
  text: { running: 'Publicando…', failed: 'No se pudo publicar' },
};

/** Hasta dónde se acerca la barra al trozo que se está subiendo, y lo que tarda: el hosting solo contesta al recibirlo entero */
const CREEP = 0.85;
const CREEP_MS = 8000;

/** Mientras se prepara no se sabe cuánto falta: una luz va y viene */
function ProgressBar({ step }: { step: PublishStep | null }) {
  const upload = step?.step === 'upload';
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
    <View style={styles.track}>
      <Animated.View style={[styles.fill, bar]}>
        <LinearGradient colors={[colors.accent, colors.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

function Action({ icon: Icon, text, main, onPress }: { icon: LucideIcon; text: string; main?: boolean; onPress: () => void }) {
  return (
    <Pressy style={{ flex: 1 }} label={text} onPress={onPress}>
      <View className={`h-10 flex-row items-center justify-center gap-1.5 rounded-full px-2 ${main ? 'bg-indigo-500' : 'bg-white/10'}`}>
        <Icon size={15} color="#fff" strokeWidth={2.5} />
        <Text className="shrink text-[13px] font-bold text-white" numberOfLines={1} maxFontSizeMultiplier={1.1}>{text}</Text>
      </View>
    </Pressy>
  );
}

/** Vuelve a la pantalla de publicar. Si ahí hay otra a medias, pregunta */
async function edit() {
  if (writing() && !(await showDialog({
    title: tr('¿Cambiar lo que estás escribiendo?'), message: tr('Se perderá lo que tienes ahora en «Nueva publicación».'),
    confirmText: tr('Cambiar'), cancelText: tr('Cancelar'), danger: true, icon: PenLine,
  }))) return;
  editPublishing();
  router.navigate('/publish');
}

function Body({ publishing }: { publishing: Publishing }) {
  const { kind, cover, running, step, error, editable } = publishing;
  const percent = step?.step === 'upload' ? Math.round(step.done * 100) : null;
  const title = tr(running ? TITLES[kind].running : error ? TITLES[kind].failed : 'Publicación detenida');
  const Icon = error ? CircleAlert : Pause;
  return (
    <>
      <View className="flex-row items-center gap-3">
        <View style={styles.cover}>
          {!!cover && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />}
          {running ? <PlayLoader size={cover ? 30 : 38} /> : <Icon size={20} color={error ? '#fca5a5' : '#fff'} />}
        </View>
        <View className="flex-1" accessible accessibilityRole={running ? 'progressbar' : 'alert'} accessibilityLabel={title}
          accessibilityValue={percent === null ? undefined : { min: 0, max: 100, now: percent }}>
          <Text className="text-[15px] font-black text-white" numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {title}{percent !== null && <Text className="text-cyan-300">{`  ${percent}%`}</Text>}
          </Text>
          <Text className="text-xs text-slate-300" numberOfLines={running ? 1 : 2} maxFontSizeMultiplier={1.1}>
            {running ? tr('Puedes seguir usando la app') : error ?? tr('Puedes seguir por donde iba.')}
          </Text>
        </View>
        {running && (
          <Pressy label={tr('Detener')} onPress={stopPublishing}>
            <View className="h-9 w-9 items-center justify-center rounded-full bg-white/10"><X size={17} color="#fff" /></View>
          </Pressy>
        )}
      </View>
      {running ? <ProgressBar step={step} /> : (
        <View className="mt-3 flex-row gap-2">
          <Action icon={RotateCcw} text={tr('Reintentar')} main onPress={retryPublishing} />
          {editable && <Action icon={PenLine} text={tr('Editar')} onPress={edit} />}
          <Action icon={Trash2} text={tr('Descartar')} onPress={discardPublishing} />
        </View>
      )}
    </>
  );
}

/** `bottom`: dónde acaba la barra de pestañas */
export function PublishBar({ bottom }: { bottom: number }) {
  const publishing = usePublishing();
  return (
    // el contenedor está siempre: si se quitara con ella, no se vería cómo se va
    <View style={[styles.place, { bottom: bottom + GAP }]} pointerEvents="box-none">
      {publishing && (
        <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOutDown.duration(200)}
          style={[styles.box, { height: publishing.running ? RUNNING : STOPPED }]}>
          <Body publishing={publishing} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 14, right: 14 },
  box: {
    justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff24',
    backgroundColor: colors.panel, boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
  },
  cover: { width: 42, height: 42, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff14' },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, overflow: 'hidden', backgroundColor: '#ffffff1a' },
  fill: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
});
