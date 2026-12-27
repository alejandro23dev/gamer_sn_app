// La alerta de que ya se ha publicado: baja desde arriba en cualquier pantalla, con la portada, y se va sola. Al tocarla se abre la publicación.
// Si hay algo delante o la app no está a la vista, espera. De un fallo avisa también, con un aviso breve (los botones están en PublishBar.tsx).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Check, CloudOff, PartyPopper } from 'lucide-react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { showToast } from './Toast';
import { Pressy } from './ui';
import { useAppActive, useCovered } from '@/lib/autoplay';
import { success } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import type { Post } from '@/lib/posts';
import { dismissPublished, usePublished, usePublishing } from '@/lib/publishing';
import { colors } from '@/lib/theme';

/** Lo que se queda a la vista */
const SHOWN = 7000;

function Card({ post }: { post: Post }) {
  const title = post.video_url ? tr('¡Tu video ya está publicado!') : post.image_url ? tr('¡Tu foto ya está publicada!') : tr('¡Ya está publicado!');
  useEffect(() => {
    success();
    AccessibilityInfo.announceForAccessibility(title);
    const timer = setTimeout(dismissPublished, SHOWN);
    return () => clearTimeout(timer);
  }, [title]);
  return (
    <Animated.View entering={FadeInUp.springify().damping(15).stiffness(170)} exiting={FadeOutUp.duration(220)} style={styles.shadow}>
      <Pressy label={`${title} ${tr('Ver la publicación')}`} onPress={() => { dismissPublished(); router.push(`/post/${post.id}`); }}>
        {/* el borde es el degradado del logo */}
        <LinearGradient colors={[colors.cyan, colors.accent, '#e879f9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.border}>
          <View style={styles.card}>
            <LinearGradient colors={['#6366f159', '#22d3ee1f', '#00000000']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View>
              <View style={styles.cover}>
                {post.image_url ? <Image source={{ uri: post.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  : <PartyPopper size={26} color="#fff" />}
              </View>
              <Animated.View entering={ZoomIn.delay(260).springify().damping(9)} style={styles.check}>
                <Check size={14} color="#fff" strokeWidth={4} />
              </Animated.View>
            </View>
            <View className="flex-1">
              <Text className="text-base font-black leading-5 text-white" numberOfLines={2} maxFontSizeMultiplier={1.2}>{title}</Text>
              <Text className="mt-0.5 text-xs text-slate-300" numberOfLines={2} maxFontSizeMultiplier={1.2}>{tr('Ya lo pueden ver los demás jugadores.')}</Text>
            </View>
            <View className="rounded-full bg-white/15 px-4 py-2">
              <Text className="text-sm font-black text-white" maxFontSizeMultiplier={1.1}>{tr('Ver')}</Text>
            </View>
          </View>
        </LinearGradient>
      </Pressy>
    </Animated.View>
  );
}

/** Se monta una sola vez en la raíz */
export function PublishedAlert() {
  const insets = useSafeAreaInsets();
  const post = usePublished();
  const error = usePublishing()?.error;
  const covered = useCovered();
  const front = useAppActive();

  useEffect(() => {
    if (error) showToast({ text: tr('No se pudo publicar'), icon: CloudOff });
  }, [error]);

  return (
    <View style={[styles.place, { top: insets.top + 8 }]} pointerEvents="box-none">
      {post && front && !covered && <Card key={post.id} post={post} />}
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 14, right: 14 },
  shadow: { borderRadius: 26, boxShadow: '0 10px 30px rgba(99, 102, 241, 0.55)' },
  border: { borderRadius: 26, padding: 1.5 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 24.5, overflow: 'hidden', backgroundColor: colors.panel,
  },
  cover: { width: 54, height: 54, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  check: {
    position: 'absolute', right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: colors.panel, backgroundColor: '#10b981',
  },
});
