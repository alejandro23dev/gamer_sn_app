// Un clip: el video de una publicación a pantalla completa y con sonido. Un toque lo para o lo sigue y dos dan Me gusta. Al acabar se para, con el
// botón de volver a verlo. A la derecha van los botones y abajo, quién lo publica y el texto. Uno apaisado se ve entero, con su portada borrosa detrás (lib/frame.ts),
// y debajo tiene un botón para girarlo y verlo grande con el teléfono tumbado (VideoViewer.tsx).
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView } from 'expo-video';
import { Heart, MessageCircle, MoreHorizontal, RotateCcw, RotateCwSquare, Send, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { CommentsSheet } from './CommentsSheet';
import { PostText } from './GameMentions';
import { Loading, Middle } from './InlineVideo';
import { PostHeader, Views, short } from './PostCard';
import { PostSheets, type PostSheet } from './PostSheets';
import { RaisedIcon } from './RaisedIcon';
import { Text } from './Text';
import { Pressy } from './ui';
import { PlayBadge, VideoViewer } from './VideoViewer';
import { useAuth } from '@/context/Auth';
import { useFeedVideo, useStarted } from '@/hooks/usePostVideo';
import { useAppActive, useCovered } from '@/lib/autoplay';
import { ago } from '@/lib/dates';
import { fillsClip } from '@/lib/frame';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import type { Post } from '@/lib/posts';
import { localUri } from '@/lib/localFiles';
import { TICK } from '@/lib/videoPool';
import { countView } from '@/lib/views';

/** Dos toques más seguidos que esto son uno doble, en milisegundos */
const DOUBLE = 230;
/** Lo que ocupa la columna de botones */
const COLUMN = 64;
/** Lo que se deja abajo para quién lo publica, el texto y las visualizaciones */
const INFO = 188;

function Playing({ url, cover, box, bottom, muted, onViewed, onDouble, onRetry }: {
  url: string;
  cover: string;
  box: ViewStyle;
  bottom: number;
  muted: boolean;
  onViewed: () => void;
  onDouble: () => void;
  onRetry: () => void;
}) {
  const front = useAppActive();
  const covered = useCovered();
  const [paused, setPaused] = useState(false);
  const { player, failed, loading, ended, replay } = useFeedVideo(url, { playing: front && !covered && !paused, muted, onViewed }, true);
  const [started, onStarted] = useStarted(player);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const progress = useSharedValue(0);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!player.duration) return;
    const next = Math.min(currentTime / player.duration, 1);
    progress.set(next < progress.get() ? next : withTiming(next, { duration: TICK * 1000, easing: Easing.linear }));
  });
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  function toggle() {
    if (ended) return replay();
    // el teléfono también lo para por su cuenta, por ejemplo al entrar una llamada
    if (!paused && started && !player.playing && player.status === 'readyToPlay') return player.play();
    setPaused(!paused);
  }

  /** Hasta que pasa un momento no se sabe si es uno o el primero de dos */
  function touch() {
    if (waiting.current) {
      clearTimeout(waiting.current);
      waiting.current = undefined;
      return onDouble();
    }
    waiting.current = setTimeout(() => {
      waiting.current = undefined;
      tap();
      toggle();
    }, DOUBLE);
  }

  if (failed) return <Middle text={tr('Reintentar')} icon={RotateCcw} onPress={onRetry} />;
  return (
    <>
      <View style={box} pointerEvents="none">
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView"
          fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} playsInline
          onFirstFrameRender={onStarted} />
        {!started && (
          <Animated.View exiting={FadeOut.duration(120)} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Animated.View>
        )}
      </View>
      {loading && <Loading />}
      {paused && !ended && (
        <Animated.View entering={ZoomIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <PlayBadge size={72} />
        </Animated.View>
      )}
      <Pressable style={StyleSheet.absoluteFill} onPress={touch} accessibilityRole="button"
        accessibilityLabel={`${tr('Video de la publicación')}. ${ended ? tr('Volver a ver') : paused ? tr('Reproducir') : tr('Pausar')}`} />
      {ended && <Middle text={tr('Volver a ver')} icon={RotateCcw} onPress={replay} />}
      <View style={[styles.track, { bottom: bottom - 8 }]} pointerEvents="none"><Animated.View style={[styles.fill, fill]} /></View>
    </>
  );
}

function Side({ icon, label, hint, count, on, onPress, onLongPress }: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  count?: number;
  on?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressy label={count ? `${label} (${count})` : label} hint={hint} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.side}>
        <View style={styles.icon}><RaisedIcon icon={icon} size={30} color="#fff" filled={on} /></View>
        {!!count && <Text maxFontSizeMultiplier={1} style={styles.count}>{short(count)}</Text>}
      </View>
    </Pressy>
  );
}

/** Los botones de debajo de un video apaisado */
function Pill({ icon: Icon, text, onPress }: { icon: LucideIcon; text: string; onPress: () => void }) {
  return (
    <Pressy label={text} onPress={onPress}>
      <View style={styles.pill}>
        <Icon size={15} color="#fff" strokeWidth={2.5} />
        <Text maxFontSizeMultiplier={1} className="text-[13px] font-bold text-white">{text}</Text>
      </View>
    </Pressy>
  );
}

export function Clip({ post, height, bottom, active, muted, onLike, onDeleted, onBlocked }: {
  post: Post;
  height: number;
  /** lo que tapa abajo la barra de pestañas */
  bottom: number;
  /** le toca: se reproduce. Los demás enseñan su portada */
  active: boolean;
  muted: boolean;
  onLike: (post: Post) => void;
  onDeleted: (id: string) => void;
  onBlocked: (user: string) => void;
}) {
  const me = useAuth().session!.user.id;
  const [ratio, setRatio] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0); // al reintentar se empieza con otro reproductor
  const [sheet, setSheet] = useState<PostSheet>(null);
  const [comments, setComments] = useState(false);
  const [open, setOpen] = useState(false);
  const [heart, setHeart] = useState(0);
  const [turned, setTurned] = useState(false);
  const [width, setWidth] = useState(0);
  const cover = localUri(post.image_url ?? '');
  const { friend, game } = post;
  const wide = ratio !== null && !fillsClip(ratio);
  const box: ViewStyle = wide
    ? { position: 'absolute', left: 0, right: 0, aspectRatio: ratio, top: '50%', transform: [{ translateY: '-50%' }] }
    : StyleSheet.absoluteFill;

  const viewed = () => countView(me, post.id);

  /** Dos toques solo lo dan: para quitarlo está el corazón */
  function double() {
    success();
    setHeart((n) => n + 1);
    if (!post.liked) onLike(post);
  }

  return (
    <View style={{ height, overflow: 'hidden', backgroundColor: '#000' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {wide && (
        <>
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={30} />
          <View style={[StyleSheet.absoluteFill, styles.veil]} />
        </>
      )}
      <View style={box}>
        {/* hasta saber su forma no se enseña: uno apaisado saldría un instante cortado */}
        <Image source={{ uri: cover }} style={[StyleSheet.absoluteFill, { opacity: ratio === null ? 0 : 1 }]} contentFit="cover"
          onLoad={(e) => setRatio(e.source.width / e.source.height || null)} />
      </View>
      {active && post.video_url && (
        <Playing key={attempt} url={post.video_url} cover={cover} box={box} bottom={bottom} muted={muted} onViewed={viewed} onDouble={double}
          onRetry={() => setAttempt(attempt + 1)} />
      )}
      {heart > 0 && (
        <View style={[StyleSheet.absoluteFill, styles.middle]} pointerEvents="none">
          <BigHeart key={heart} />
        </View>
      )}

      <LinearGradient colors={['#00000000', '#000000b3']} style={[styles.shade, { height: bottom + 215 }]} pointerEvents="none" />
      {wide && ratio > 1 && !!post.video_url && (
        // debajo del video
        <View style={[styles.pills, { top: Math.min((height + width / ratio) / 2 + 12, height - bottom - INFO) }]} pointerEvents="box-none">
          <Pill icon={RotateCwSquare} text={tr('Girar')} onPress={() => setTurned(true)} />
        </View>
      )}
      <View style={[styles.info, { bottom: bottom + 2 }]} pointerEvents="box-none">
        <PostHeader author={post.author} friend={friend} game={game} date={ago(post.created_at)} photo
          onAuthor={() => router.push(post.mine ? '/profile' : `/player/${post.author.id}`)}
          onFriend={() => router.push(friend?.id === me ? '/profile' : `/player/${friend?.id}`)}
          onGame={() => router.push(`/game/${game?.id}`)} />
        {!!post.content && (
          <Pressable onPress={() => setOpen(!open)} accessibilityLabel={post.content}>
            <PostText content={post.content} numberOfLines={open ? 12 : 2} className="px-4 pb-1 pt-2 text-[15px] leading-5 text-white" />
          </Pressable>
        )}
        {/* lo último de abajo: por largo que sea el texto, y también al abrirlo, están siempre a la misma altura */}
        <View className="pb-2"><Views count={post.views} shadow /></View>
      </View>
      <View style={[styles.column, { bottom: bottom + 10 }]} pointerEvents="box-none">
        <Side icon={Heart} on={post.liked} count={post.likes} label={post.liked ? tr('Quitar Me gusta') : tr('Me gusta')}
          hint={tr('Mantén pulsado para ver quién ha dado Me gusta')} onPress={() => onLike(post)} onLongPress={() => setSheet('likers')} />
        <Side icon={MessageCircle} count={post.comments} label={tr('Comentar')} onPress={() => setComments(true)} />
        <Side icon={Send} label={tr('Enviar a un amigo')} onPress={() => setSheet('share')} />
        <Side icon={MoreHorizontal} label={tr('Más opciones')} onPress={() => setSheet('menu')} />
      </View>

      {turned && post.video_url && <VideoViewer url={post.video_url} cover={cover} muted={muted} turned onViewed={viewed} onClose={() => setTurned(false)} />}
      {comments && <CommentsSheet post={post} onClose={() => setComments(false)} />}
      <PostSheets post={post} open={sheet} onOpen={setSheet} onDeleted={onDeleted} onBlocked={onBlocked} />
    </View>
  );
}

/** El corazón grande de los dos toques: sale y se va solo */
function BigHeart() {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(250)} onLayout={() => setTimeout(() => setGone(true), 650)}>
      <Heart size={110} color="#fff" fill="#fff" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veil: { backgroundColor: '#00000066' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  info: { position: 'absolute', left: 0, right: COLUMN },
  column: { position: 'absolute', right: 0, width: COLUMN, alignItems: 'center', gap: 10 },
  pills: { position: 'absolute', left: COLUMN, right: COLUMN, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 17, backgroundColor: '#00000080' },
  side: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  // sin sombra, en un video claro no se verían
  icon: { filter: [{ dropShadow: { offsetX: 0, offsetY: 1, standardDeviation: 2, color: '#000000a6' } }] },
  count: { color: '#fff', fontSize: 13, fontWeight: '700', textShadowColor: '#000000b3', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  track: { position: 'absolute', left: 16, right: 16, height: 2, borderRadius: 1, overflow: 'hidden', backgroundColor: '#ffffff40' },
  fill: { height: '100%', backgroundColor: '#fff' },
});
