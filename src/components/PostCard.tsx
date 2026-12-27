// Una publicación del muro: quién la escribe (dentro de la foto o de la portada del video, si los hay), su texto y los botones. No es una
// tarjeta: va sobre el fondo y termina en una línea que la separa de la siguiente. El menú de los tres puntos y las demás
// ventanas están en PostSheets.tsx.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Eye, Heart, ImageOff, MessageCircle, MoreHorizontal, Send, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from './Avatar';
import { PostText } from './GameMentions';
import { InlineVideo } from './InlineVideo';
import { PlatformBadge } from './platforms';
import { PostSheets, type PostSheet } from './PostSheets';
import { RaisedIcon } from './RaisedIcon';
import { Text } from './Text';
import { Pressy } from './ui';
import { VideoViewer } from './VideoViewer';
import { useAuth } from '@/context/Auth';
import { ago } from '@/lib/dates';
import { FONT } from '@/lib/font';
import { CLIP, fillsClip } from '@/lib/frame';
import { tr } from '@/lib/i18n';
import type { Post, PostAuthor, PostGame } from '@/lib/posts';
import { localUri } from '@/lib/localFiles';
import { countView } from '@/lib/views';
import { useWindow } from '@/lib/windows';

/** El corazón con Me gusta */
const LIKE = '#fff';
/** Tamaño de los iconos de abajo */
const ICON = 27;
const GREY = '#e2e8f0';
/** El sitio de las cuentas (Me gusta y comentarios). Hasta 99 es siempre el mismo, haya o no número: los iconos no se mueven. Con más, crece */
const COUNT = 20;

/** 999, 1.2K, 15K, 2M: para que ocupe poco */
export function short(n: number) {
  if (n < 1000) return String(n);
  const [value, unit] = n < 999_500 ? [n / 1000, 'K'] : [n / 1_000_000, 'M'];
  return `${value < 9.95 ? value.toFixed(1).replace('.0', '') : Math.round(value)}${unit}`;
}
/** Del color del fondo a nada, cada vez más despacio para que no se note dónde acaba */
const EDGE = ['#05060f', '#05060f8c', '#05060f33', '#05060f00'] as const;

/** La forma con la que se ve una foto: ni más alta que 4:5 ni más ancha que 16:9 */
export const photoRatio = (width: number, height: number) =>
  (width && height ? Math.min(1.78, Math.max(0.8, width / height)) : 1.25);

/** La de un video, por su portada: los verticales, como en Clips; los demás, enteros, como una foto */
export const videoRatio = (width: number, height: number) => (fillsClip(width / height) ? CLIP : photoRatio(width, height));

/** La foto a pantalla completa */
function Viewer({ url, onClose }: { url: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  useWindow(true);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000000f2' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr('Cerrar')}>
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" />
        </Pressable>
        <View className="absolute right-4" style={{ top: insets.top + 12 }}>
          <Pressy label={tr('Cerrar')} onPress={onClose} className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
            <X size={20} color="#fff" />
          </Pressy>
        </View>
      </View>
    </Modal>
  );
}

/** La foto se funde un poco con el fondo por arriba y por abajo. Va encima de ella y deja pasar los toques */
export function PhotoEdges() {
  return (
    <>
      <LinearGradient colors={EDGE} style={[styles.edge, { top: 0 }]} pointerEvents="none" />
      <LinearGradient colors={EDGE} start={{ x: 0, y: 1 }} end={{ x: 0, y: 0 }} style={[styles.edge, { bottom: 0 }]} pointerEvents="none" />
    </>
  );
}

/** Lo que va encima de la foto, arriba. El degradado oscurece solo esa parte y deja pasar los toques a la foto */
export function PhotoTop({ shade = true, children }: { shade?: boolean; children: ReactNode }) {
  return (
    <>
      {shade && <LinearGradient colors={['#05060fcc', '#05060f00']} style={styles.shade} pointerEvents="none" />}
      <View style={styles.top} pointerEvents="box-none">{children}</View>
    </>
  );
}

/** El avatar de quien publica y, si hay un amigo etiquetado, cada uno de los dos que ocupan su sitio */
const AVATAR = 44;
const DUO = 29;

/** Lo que va antes y después del juego, que sale en negrita: en inglés va delante */
const [clipBefore, clipAfter] = tr('Clip de {game}').split('{game}');

/** Quién publica. Con foto va dentro de ella, arriba; la sombra deja leer las letras sobre cualquier foto. `children`: el botón de la derecha */
export function PostHeader({ author, friend, game, date, photo, online, friendOnline, onAuthor, onFriend, onGame, beside, besideGame, children }: {
  author: PostAuthor;
  /** el amigo etiquetado: «Ana y Neo», con los dos avatares en el sitio de uno */
  friend?: PostAuthor | null;
  /** el juego etiquetado: «Clip de Rocket League», debajo del nombre */
  game?: PostGame | null;
  date: string;
  photo: boolean;
  online?: boolean;
  friendOnline?: boolean;
  onAuthor?: () => void;
  onFriend?: () => void;
  onGame?: () => void;
  /** al lado del nombre */
  beside?: ReactNode;
  /** al lado del juego o, si no hay, en su sitio */
  besideGame?: ReactNode;
  children?: ReactNode;
}) {
  const shadow = photo ? styles.shadow : undefined;
  // con juego, el nombre deja menos sitio debajo: van pegados
  const name = (who: PostAuthor) => (
    <Text className={`text-base font-black text-white ${game ? 'leading-[18px]' : ''}`} numberOfLines={1} style={shadow}>{who.alias}</Text>
  );
  return (
    <View className="flex-row items-center gap-3 px-4 pb-3" style={{ paddingTop: photo ? 16 : 0 }} pointerEvents="box-none">
      {friend ? (
        <View style={{ width: AVATAR, height: AVATAR }}>
          <Pressy style={{ width: DUO }} label={author.alias} disabled={!onAuthor} onPress={onAuthor}>
            {/* la corona, a la izquierda: a la derecha la taparía el otro avatar */}
            <Avatar icon={author.avatar_icon} color={author.avatar_color} size={DUO} online={online} player={author} crown="left" />
          </Pressy>
          <Pressy style={{ position: 'absolute', right: 0, bottom: 0 }} label={friend.alias} disabled={!onFriend} onPress={onFriend}>
            <Avatar icon={friend.avatar_icon} color={friend.avatar_color} size={DUO} online={friendOnline} player={friend} />
          </Pressy>
        </View>
      ) : (
        <Pressy label={author.alias} disabled={!onAuthor} onPress={onAuthor}>
          <Avatar icon={author.avatar_icon} color={author.avatar_color} size={AVATAR} online={online} player={author} />
        </Pressy>
      )}
      <View className="flex-1" pointerEvents="box-none">
        <View className="flex-row items-center gap-1.5" pointerEvents="box-none">
          {friend ? (
            <>
              <Pressy style={{ flexShrink: 1 }} label={author.alias} disabled={!onAuthor} onPress={onAuthor}>{name(author)}</Pressy>
              <Text className={`text-base ${game ? 'leading-[18px]' : ''} ${photo ? 'text-white' : 'text-slate-300'}`} style={shadow}>{tr('y')}</Text>
              <Pressy style={{ flexShrink: 1 }} label={friend.alias} disabled={!onFriend} onPress={onFriend}>{name(friend)}</Pressy>
            </>
          ) : (
            <View className="shrink flex-row items-center gap-1.5" pointerEvents="none">
              <View className="shrink">{name(author)}</View>
              <PlatformBadge platform={author.platform} size={14} />
            </View>
          )}
          {beside}
        </View>
        {(game || besideGame) && (
          <View className="flex-row items-center gap-1.5" pointerEvents="box-none">
            {game && (
              <Pressy style={{ flexShrink: 1 }} label={tr('Clip de {game}', { game: game.title })} disabled={!onGame} onPress={onGame}>
                <Text className={`text-[11px] font-normal leading-[14px] ${photo ? 'text-white' : 'text-slate-300'}`} numberOfLines={1} style={shadow}>
                  {clipBefore}<Text className="font-bold">{game.title}</Text>{clipAfter}
                </Text>
              </Pressy>
            )}
            {besideGame}
          </View>
        )}
        <View pointerEvents="none">
          <Text className={`text-xs ${photo ? 'text-white' : 'text-slate-500'}`} style={shadow}>{date}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

/** La foto (o la portada de `video`), de lado a lado y con `children` encima, en la parte de arriba */
function PostImage({ url, video, onViewed, children }: { url: string; video?: string | null; onViewed: () => void; children: ReactNode }) {
  const [ratio, setRatio] = useState(video ? CLIP : 1.25);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const top = <PhotoTop>{children}</PhotoTop>;
  // sin portada, un video se puede ver igual
  if (failed && !video) {
    return (
      <View className="mb-1 h-52 items-center justify-center gap-2 bg-white/5 pt-16">
        <ImageOff size={28} color="#64748b" />
        <Text className="text-xs text-slate-500">{tr('No se pudo cargar la foto')}</Text>
        {top}
      </View>
    );
  }
  return (
    <View className="mb-1">
      {/* sin Pressy: al tocarla se abre, pero no se encoge ni vibra. Con video, los toques son para él (InlineVideo) */}
      <Pressable accessible={!video} accessibilityRole="button" accessibilityLabel={tr('Ver la foto')} onPress={() => setOpen(true)}>
        <Image source={{ uri: url }} contentFit="cover" transition={200}
          style={{ width: '100%', aspectRatio: ratio, backgroundColor: '#ffffff0d' }}
          onLoad={(e) => setRatio((video ? videoRatio : photoRatio)(e.source.width, e.source.height))}
          onError={() => setFailed(true)} />
        {!video && <PhotoEdges />}
      </Pressable>
      {!!video && (
        <InlineVideo url={video} cover={url} onOpen={() => setOpen(true)} onViewed={onViewed} openHint={tr('Mantén pulsado para verlo a pantalla completa')}>
          <PhotoEdges />
        </InlineVideo>
      )}
      {top}
      {open && (video
        ? <VideoViewer url={video} cover={url} onViewed={onViewed} onClose={() => setOpen(false)} />
        : <Viewer url={url} onClose={() => setOpen(false)} />)}
    </View>
  );
}


// ---------- botones ----------

/** Los botones de abajo: el icono, sin fondo */
function Action({ onPress, onLongPress, label, hint, children }: {
  onPress?: () => void;
  onLongPress?: () => void;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const body = <View className="flex-row items-center px-1 py-2">{children}</View>;
  return onPress ? <Pressy label={label} hint={hint} onPress={onPress} onLongPress={onLongPress}>{body}</Pressy> : <View accessible accessibilityLabel={label}>{body}</View>;
}

/** El corazón, con su cuenta. Un toque da o quita el Me gusta; dejarlo pulsado enseña quién lo ha dado */
function LikeButton({ post, onLike, onHold }: { post: Post; onLike: (post: Post) => void; onHold: () => void }) {
  const action = post.liked ? tr('Quitar Me gusta') : tr('Me gusta');
  return (
    <Action label={post.likes ? `${action} (${post.likes})` : action} hint={tr('Mantén pulsado para ver quién ha dado Me gusta')}
      onPress={() => onLike(post)} onLongPress={onHold}>
      <RaisedIcon icon={Heart} size={ICON} color={post.liked ? LIKE : GREY} filled={post.liked} />
      <View style={styles.count}>
        {post.likes > 0 && (
          <Animated.Text key={post.likes} entering={FadeInUp.duration(180)} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1} style={styles.number}>
            {short(post.likes)}
          </Animated.Text>
        )}
      </View>
    </Action>
  );
}

/** La línea entre una publicación y la siguiente: de lado a lado, se apaga en los bordes y queda a la misma distancia de las dos */
export function Separator() {
  return (
    <LinearGradient colors={['#6366f100', '#6366f1b3', '#22d3ee80', '#6366f100']} locations={[0, 0.3, 0.7, 1]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
      // arriba, 8 menos: es lo que ya dejan los botones por debajo de su icono
      style={{ height: 1.5, marginTop: 20, marginBottom: 28 }} />
  );
}

/** Cuántos jugadores han visto un video, debajo de su texto. Ocupa siempre lo mismo, también con cero o mientras no se sabe: nada se mueve al llegar */
export function Views({ count, shadow }: { count?: number; shadow?: boolean }) {
  return (
    <View style={styles.views}>
      {count !== undefined && (
        <>
          <Eye size={15} color={shadow ? '#fff' : '#94a3b8'} />
          <Text className={`text-[13px] ${shadow ? 'text-white' : 'text-slate-400'}`} maxFontSizeMultiplier={1.2} numberOfLines={1}
            style={shadow ? styles.shadow : undefined}>
            {count === 1 ? tr('1 visualización') : tr('{n} visualizaciones', { n: short(count) })}
          </Text>
        </>
      )}
    </View>
  );
}

const CAPTION = 'text-[16px] leading-6';

/** El texto debajo de una foto o un video: una sola línea y, si no cabe, «más». Al tocarlo se ve entero y al volver a tocarlo se recoge. Si cabe,
 *  tocarlo abre la publicación, como cualquier otro texto */
function Caption({ content, onOpen }: { content: string; onOpen: () => void }) {
  const [long, setLong] = useState(false);
  const [whole, setWhole] = useState(false);
  // en una línea no hay saltos: lo que va detrás de uno también cuenta para llenarla
  const line = content.trim().replace(/\s+/g, ' ');
  return (
    <Pressable className="px-4 pb-1 pt-2" accessibilityRole="button" accessibilityLabel={content}
      accessibilityState={long ? { expanded: whole } : undefined} onPress={long ? () => setWhole(!whole) : onOpen}>
      {whole ? <PostText content={content} className={`${CAPTION} text-slate-100`} /> : (
        <View>
          <View className="flex-row">
            <PostText content={line} numberOfLines={1} className={`shrink ${CAPTION} text-slate-100`} />
            {long && <Text className={`${CAPTION} pl-1.5 text-slate-400`}>{tr('más')}</Text>}
          </View>
          {/* el mismo texto sin límite de líneas y sin verse: con el límite puesto no se sabe si falta algo */}
          <View className="absolute inset-x-0 top-0 opacity-0" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <PostText content={line} className={CAPTION} onTextLayout={(e) => setLong(e.nativeEvent.lines.length > 1)} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

export function PostCard({ post, index = 0, online, friendOnline, detail, inProfile, onLike, onDeleted, onBlocked }: {
  post: Post;
  index?: number;
  /** su autor está en línea */
  online?: boolean;
  /** el amigo etiquetado está en línea */
  friendOnline?: boolean;
  /** la pantalla de la publicación: el botón de comentar no hace falta y el texto sale entero */
  detail?: boolean;
  /** se ve dentro del perfil de su autor: tocar su nombre no lleva a ningún sitio */
  inProfile?: boolean;
  onLike: (post: Post) => void;
  onDeleted: (id: string) => void;
  /** se ha bloqueado a su autor */
  onBlocked: (user: string) => void;
}) {
  const me = useAuth().session!.user.id;
  const [sheet, setSheet] = useState<PostSheet>(null);
  const open = () => router.push(`/post/${post.id}`);

  const photo = post.image_url && localUri(post.image_url);
  const { friend, game } = post;
  const header = (
    <PostHeader author={post.author} friend={friend} game={game} date={ago(post.created_at)} photo={!!photo} online={online} friendOnline={friendOnline}
      onGame={() => router.push(`/game/${game?.id}`)}
      onFriend={() => router.push(friend?.id === me ? '/profile' : `/player/${friend?.id}`)}
      onAuthor={inProfile ? undefined : () => router.push(post.mine ? '/profile' : `/player/${post.author.id}`)}>
      <Pressy label={tr('Más opciones')} onPress={() => setSheet('menu')}
        className={`h-9 w-9 items-center justify-center rounded-full ${photo ? 'bg-black/50' : 'bg-white/5'}`}>
        <MoreHorizontal size={20} color={photo ? '#fff' : '#94a3b8'} />
      </Pressy>
    </PostHeader>
  );

  const text = (
    <PostText content={post.content} numberOfLines={detail ? undefined : 8}
      className={`px-4 ${CAPTION} text-slate-100 ${photo ? 'pb-1 pt-2' : 'pb-3'}`} />
  );

  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 50).duration(300)}>
      {photo ? <PostImage url={photo} video={post.video_url} onViewed={() => countView(me, post.id)}>{header}</PostImage> : header}
      {!!post.content && (detail ? text
        : photo ? <Caption key={post.content} content={post.content} onOpen={open} />
          : <Pressy label={post.content} onPress={open}>{text}</Pressy>)}
      {!!photo && !!post.video_url && <Views count={post.views} />}

      {/* los tres botones, a la izquierda y juntos: sus cuentas tienen un ancho mínimo (COUNT) */}
      <View className="flex-row items-center px-3 pt-1.5">
        <LikeButton post={post} onLike={onLike} onHold={() => setSheet('likers')} />
        <Action label={tr('Comentar')} onPress={detail ? undefined : open}>
          <MessageCircle size={ICON} color={GREY} />
          <View style={styles.count}>
            {post.comments > 0 && <Text numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1} style={styles.number}>{short(post.comments)}</Text>}
          </View>
        </Action>
        <Action label={tr('Enviar a un amigo')} onPress={() => setSheet('share')}>
          {/* sin cuenta al lado: algo más ancho, para acertar con el dedo */}
          <View style={{ width: 40 }}><Send size={ICON - 1} color={GREY} /></View>
        </Action>
      </View>
      <Separator />

      <PostSheets post={post} open={sheet} onOpen={setSheet} onDeleted={onDeleted} onBlocked={onBlocked} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  views: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 16 },
  edge: { position: 'absolute', left: 0, right: 0, height: 36 },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, height: 110 },
  count: { minWidth: COUNT, marginLeft: 4 },
  number: { color: '#fff', fontFamily: FONT, fontSize: 14, lineHeight: 27, fontWeight: '700' },
  shadow: { textShadowColor: '#000000b3', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
});
