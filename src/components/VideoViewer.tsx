// El video de una publicación, a pantalla completa y con los controles del teléfono. El reproductor solo existe mientras está
// abierto: en el muro se ve la portada, que no gasta datos.
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Play, VideoOff, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { Pressy } from './ui';
import { videoSource } from '@/lib/adVideo';
import { tr } from '@/lib/i18n';
import { useWindow } from '@/lib/windows';

/** El botón de «play» encima de una portada. Deja pasar los toques */
export function PlayBadge({ size = 68 }: { size?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2 }]}>
        {/* el triángulo parece centrado un poco a la derecha */}
        <Play size={size * 0.44} color="#fff" fill="#fff" style={{ marginLeft: size * 0.06 }} />
      </View>
    </View>
  );
}

export function VideoViewer({ url, cover, onClose }: { url: string; cover: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const retried = useRef(false);
  const alive = useRef(true);
  useWindow(true);

  const player = useVideoPlayer({ uri: url, useCaching: true }, (p) => {
    p.loop = true;
    p.play();
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEventListener(player, 'statusChange', async ({ status }) => {
    if (status !== 'error') return;
    if (retried.current) return setFailed(true);
    // iOS solo reproduce desde internet si el servidor sabe enviarlo a trozos: si no puede, se descarga entero y se vuelve a probar
    retried.current = true;
    try {
      const file = await videoSource(url);
      if (!alive.current) return;
      await player.replaceAsync(file);
      if (alive.current) player.play();
    } catch {
      if (alive.current) setFailed(true);
    }
  });

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top + 12, paddingBottom: insets.bottom }}>
        {/* encima del video, no sobre él: ahí tiene el teléfono sus propios controles */}
        <View className="items-end px-4 pb-3">
          <Pressy label={tr('Cerrar')} onPress={onClose} className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
            <X size={20} color="#fff" />
          </Pressy>
        </View>
        <View style={{ flex: 1 }}>
          {failed ? (
            <View className="flex-1 items-center justify-center gap-2">
              <VideoOff size={32} color="#64748b" />
              <Text className="text-sm text-slate-400">{tr('No se pudo cargar el video')}</Text>
            </View>
          ) : (
            <>
              <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls surfaceType="textureView"
                fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} playsInline
                accessibilityLabel={tr('Video de la publicación')} onFirstFrameRender={() => setStarted(true)} />
              {!started && (
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="contain" />
                  <View style={[StyleSheet.absoluteFill, styles.center]}><ActivityIndicator size="large" color="#fff" /></View>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060f99', borderWidth: 2, borderColor: '#ffffffd9' },
});
