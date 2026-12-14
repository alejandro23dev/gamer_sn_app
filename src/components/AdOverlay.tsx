// Anuncios internos a pantalla completa: los crea el administrador en Supabase (tabla ads).
// El usuario no puede cerrarlos: se van solos al terminar su tiempo (15 s como máximo).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOnline } from '@/hooks/useNetwork';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

type Ad = { id: number; image: string; body: string; time: number };

/** Mismo tope que la tabla ads de db.sql */
const MAX_SECONDS = 15;
/** Si la conexión tarda más que esto, ya no se interrumpe al usuario */
const TOO_LATE = 15000;
const IMAGE_WAIT = 6000;

/**
 * La imagen se descarga antes de enseñar el anuncio: así los segundos en pantalla
 * son solo los suyos. Si no llega, se muestra el texto o se salta.
 */
async function prepare(ad: Ad): Promise<Ad | null> {
  if (!ad.image) return ad;
  const loaded = await Promise.race([
    Image.prefetch(ad.image, 'memory-disk').catch(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), IMAGE_WAIT)),
  ]);
  if (loaded) return ad;
  return ad.body ? { ...ad, image: '' } : null;
}

function FullScreenAd({ ad, onDone }: { ad: Ad; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const seconds = Math.min(ad.time, MAX_SECONDS);
  const [left, setLeft] = useState(seconds);
  const progress = useSharedValue(0);

  useEffect(() => {
    supabase.rpc('mark_ad_viewed', { p_id: ad.id }).then(() => {});
    progress.value = withTiming(1, { duration: seconds * 1000, easing: Easing.linear });
    const tick = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(tick);
  }, [ad.id, seconds, progress]);

  useEffect(() => {
    if (left <= 0) onDone();
  }, [left, onDone]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.screen}>
      {ad.image ? (
        <>
          {/* la misma imagen difuminada rellena lo que sobre, sin recortar el anuncio */}
          <Image source={ad.image} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
          <Image source={ad.image} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory-disk"
            accessibilityLabel={tr('Imagen del anuncio')} />
        </>
      ) : (
        <LinearGradient colors={['#2a1649', '#141845', colors.night]} style={StyleSheet.absoluteFill} />
      )}

      {!!ad.body && (ad.image ? (
        <LinearGradient colors={['#00000000', '#000000e6']} style={[styles.caption, { paddingBottom: insets.bottom + 24 }]}>
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.3 }}>
            <Text style={styles.captionText}>{ad.body}</Text>
          </ScrollView>
        </LinearGradient>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.center}>
          <Text style={styles.headline}>{ad.body}</Text>
        </ScrollView>
      ))}

      <View style={[styles.top, { top: insets.top + 10 }]}>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, bar]} />
        </View>
        <Text style={styles.countdown}>{tr('Se cierra en {n} s', { n: Math.max(left, 0) })}</Text>
      </View>
    </Animated.View>
  );
}

/** Se monta una vez al abrir la app (o al iniciar sesión) y enseña los anuncios vigentes */
export function AdOverlay() {
  const online = useOnline();
  const [openedAt] = useState(() => Date.now());
  const [queue, setQueue] = useState<Ad[] | null>(null);

  useEffect(() => {
    if (!online || queue || Date.now() - openedAt > TOO_LATE) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.rpc('active_ads');
      if (!data) return;
      const ads = (await Promise.all((data as Ad[]).map(prepare))).filter((ad): ad is Ad => !!ad);
      if (!cancelled && Date.now() - openedAt <= TOO_LATE) setQueue(ads);
    })();
    return () => {
      cancelled = true;
    };
  }, [online, queue, openedAt]);

  const ad = queue?.[0];
  if (!ad) return null;
  const next = () => setQueue((list) => list?.filter((a) => a.id !== ad.id) ?? null);

  // el botón "atrás" de Android tampoco lo cierra
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent
      onRequestClose={() => {}}>
      <FullScreenAd key={ad.id} ad={ad} onDone={next} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  dim: { backgroundColor: '#00000080' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 48, paddingHorizontal: 24 },
  captionText: { color: '#fff', fontSize: 18, lineHeight: 26, textAlign: 'center', fontWeight: '600' },
  center: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 96 },
  headline: { color: '#fff', fontSize: 30, lineHeight: 40, textAlign: 'center', fontWeight: '900' },
  top: { position: 'absolute', left: 16, right: 16, gap: 8, alignItems: 'flex-end' },
  track: { alignSelf: 'stretch', height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: '#ffffff40' },
  fill: { height: 4, backgroundColor: colors.cyan },
  countdown: {
    color: '#fff', fontSize: 12, fontWeight: '700', backgroundColor: '#000000a6',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden',
  },
});
