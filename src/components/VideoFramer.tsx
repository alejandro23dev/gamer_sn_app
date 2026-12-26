// El encuadre de un video que no es vertical (9:16), para quien quiera que llene la pantalla: se desliza para elegir la parte que se queda, o se deja
// entero. Aquí no se corta nada: se corta al comprimirlo para subirlo (lib/video.ts). Al cerrar sin elegir se queda como estaba.
import { VideoView } from 'expo-video';
import { Check, Maximize, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { Pressy } from './ui';
import { usePostVideo } from '@/hooks/usePostVideo';
import { useAppActive } from '@/lib/autoplay';
import { CLIP, frameStyle, type Frame } from '@/lib/frame';
import { tr } from '@/lib/i18n';
import type { Trim } from '@/lib/trim';
import { useWindow } from '@/lib/windows';

const clamp = (at: number) => Math.min(1, Math.max(0, at));

export function VideoFramer({ url, trim, frame, onDone, onClose }: {
  url: string;
  trim?: Trim;
  /** el encuadre que tiene ahora o, si está entero, por dónde se empieza */
  frame: Frame;
  /** sin encuadre: entero */
  onDone: (frame?: Frame) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const front = useAppActive();
  const { ratio } = frame;
  const [at, setAt] = useState(frame.at);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const grabbed = useRef({ from: 0, at });
  useWindow(true);
  const { player, loading } = usePostVideo(url, { playing: front, muted: true, trim });

  // el hueco de 9:16 más grande que cabe
  const height = Math.min(room.height, room.width / CLIP);
  const width = height * CLIP;
  const tall = ratio < CLIP; // más alto que 9:16: se mueve de arriba abajo
  const extra = tall ? width / ratio - height : height * ratio - width; // lo que sobra
  const finger = ({ nativeEvent }: GestureResponderEvent) => (tall ? nativeEvent.pageY : nativeEvent.pageX);

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }]}>
        <View className="flex-row items-center justify-between px-4 pb-3">
          <Pressy label={tr('Cancelar')} onPress={onClose}>
            <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10"><X size={21} color="#fff" /></View>
          </Pressy>
          <Text className="text-lg font-black text-white">{tr('Encuadra tu video')}</Text>
          <Pressy label={tr('Listo')} onPress={() => onDone({ ratio, at })}>
            <View className="h-10 flex-row items-center gap-1.5 rounded-full bg-indigo-500 px-4">
              <Check size={18} color="#fff" strokeWidth={3} />
              <Text className="text-base font-bold text-white">{tr('Listo')}</Text>
            </View>
          </Pressy>
        </View>

        <View style={styles.room} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
          {height > 0 && (
            <View style={[styles.stage, { width, height }]}
              onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => { grabbed.current = { from: finger(e), at }; }}
              onResponderMove={(e) => setAt(clamp(grabbed.current.at - (finger(e) - grabbed.current.from) / extra))}
              accessible accessibilityRole="adjustable" accessibilityLabel={tr('Parte del video que se ve')}
              accessibilityValue={{ min: 0, max: 100, now: Math.round(at * 100) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => setAt(clamp(at + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))}>
              <View style={frameStyle({ ratio, at })} pointerEvents="none">
                <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView"
                  fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} playsInline />
              </View>
              {loading && <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none"><ActivityIndicator size="large" color="#fff" /></View>}
            </View>
          )}
        </View>

        <Text className="px-6 text-center text-sm text-slate-300">
          {tall ? tr('Desliza el video hacia arriba o hacia abajo para elegir la parte que se ve.') : tr('Desliza el video hacia los lados para elegir la parte que se ve.')}
        </Text>
        <Text className="px-6 pt-1 text-center text-xs text-slate-500">{tr('Así llena la pantalla, pero lo demás se corta y se ve con menos calidad.')}</Text>
        <View className="items-center pt-4">
          <Pressy label={tr('Dejarlo entero')} onPress={() => onDone()}>
            <View className="h-11 flex-row items-center gap-2 rounded-full bg-white/10 px-5">
              <Maximize size={17} color="#fff" />
              <Text className="text-base font-bold text-white">{tr('Dejarlo entero')}</Text>
            </View>
          </Pressy>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060f' },
  room: { flex: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: 24, marginBottom: 16 },
  stage: { overflow: 'hidden', borderRadius: 18, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
