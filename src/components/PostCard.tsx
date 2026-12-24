// Una publicación del muro: quién la escribe (dentro de la foto, si la hay), su texto y los botones. No es una
// tarjeta: va sobre el fondo y termina en una línea que la separa de la siguiente. El menú de los tres puntos tiene
// eliminarla (si es tuya) o reportarla y bloquear a su autor (si no).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ban, Flag, Heart, ImageOff, MessageCircle, MoreHorizontal, Send, Trash2, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeInDown, FadeInUp, interpolate, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from './Avatar';
import { showDialog } from './Dialog';
import { InviteSheet } from './InviteSheet';
import { LikeHeart } from './LikeHeart';
import { LikersSheet } from './LikersSheet';
import { PlatformBadge } from './platforms';
import { ReportSheet } from './ReportSheet';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { ago } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { FONT } from '@/lib/font';
import { tr } from '@/lib/i18n';
import { POST_REPORT_REASONS, blockUser, reportPost } from '@/lib/moderation';
import { deletePost, sharePost, type Post, type PostAuthor } from '@/lib/posts';
import { colors } from '@/lib/theme';
import { useWindow } from '@/lib/windows';

/** Las chispas del corazón, del color de la app */
const LIKE = colors.accent;
const LIKE_LIGHT = '#a5b4fc';
/** Tamaño de los iconos de abajo */
const ICON = 27;
const GREY = '#cbd5e1';
/** Del color del fondo a nada, cada vez más despacio para que no se note dónde acaba */
const EDGE = ['#05060f', '#05060f8c', '#05060f33', '#05060f00'] as const;

/** La forma con la que se ve una foto: ni más alta que 4:5 ni más ancha que 16:9 */
export const photoRatio = (width: number, height: number) =>
  (width && height ? Math.min(1.78, Math.max(0.8, width / height)) : 1.25);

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

/** Quién publica. Con foto va dentro de ella, arriba; la sombra deja leer las letras sobre cualquier foto. `children`: el botón de la derecha */
export function PostHeader({ author, date, photo, online, onAuthor, children }: {
  author: PostAuthor;
  date: string;
  photo: boolean;
  online?: boolean;
  onAuthor?: () => void;
  children?: ReactNode;
}) {
  const shadow = photo ? styles.shadow : undefined;
  return (
    <View className="flex-row items-center gap-3 px-4 pb-3" style={{ paddingTop: photo ? 16 : 0 }} pointerEvents="box-none">
      <Pressy label={author.alias} disabled={!onAuthor} onPress={onAuthor}>
        <Avatar icon={author.avatar_icon} color={author.avatar_color} size={44} online={online} player={author} />
      </Pressy>
      <View className="flex-1" pointerEvents="none">
        <View className="flex-row items-center gap-1.5">
          <Text className="shrink text-base font-black text-white" numberOfLines={1} style={shadow}>{author.alias}</Text>
          <PlatformBadge platform={author.platform} size={14} />
        </View>
        <Text className={`text-xs ${photo ? 'text-white' : 'text-slate-500'}`} style={shadow}>{date}</Text>
      </View>
      {children}
    </View>
  );
}

/** La foto, de lado a lado y con `children` encima, en la parte de arriba */
function PostImage({ url, children }: { url: string; children: ReactNode }) {
  const [ratio, setRatio] = useState(1.25);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const top = <PhotoTop>{children}</PhotoTop>;
  if (failed) {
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
      {/* sin Pressy: al tocarla se abre, pero no se encoge ni vibra */}
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Ver la foto')} onPress={() => setOpen(true)}>
        <Image source={{ uri: url }} contentFit="cover" transition={200}
          style={{ width: '100%', aspectRatio: ratio, backgroundColor: '#ffffff0d' }}
          onLoad={(e) => setRatio(photoRatio(e.source.width, e.source.height))}
          onError={() => setFailed(true)} />
        <PhotoEdges />
      </Pressable>
      {top}
      {open && <Viewer url={url} onClose={() => setOpen(false)} />}
    </View>
  );
}


// ---------- botones ----------

const BURST = 7;

/** Una chispa del estallido del corazón: sale hacia su ángulo y se apaga */
function Spark({ progress, angle, color }: { progress: SharedValue<number>; angle: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const distance = interpolate(progress.value, [0, 1], [3, 28]);
    return {
      opacity: interpolate(progress.value, [0, 0.12, 1], [0, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * distance }, { translateY: Math.sin(angle) * distance },
        { scale: interpolate(progress.value, [0, 1], [0.5, 1.1]) },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: ICON / 2 - 3, top: ICON / 2 - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: color }, style]} />;
}

/** Los botones de abajo: icono y, si hay, su cuenta, sin fondo */
function Action({ onPress, label, children }: {
  onPress?: () => void;
  label: string;
  children: ReactNode;
}) {
  const body = <View className="flex-row items-center gap-2 px-2 py-2">{children}</View>;
  return onPress ? <Pressy label={label} onPress={onPress}>{body}</Pressy> : <View accessible accessibilityLabel={label}>{body}</View>;
}

/**
 * El corazón: al dar Me gusta late, se inclina y suelta chispas; al quitarlo se encoge un poco. El número es otro botón:
 * enseña quién lo ha dado
 */
function LikeButton({ post, onLike, onCount }: { post: Post; onLike: (post: Post) => void; onCount: () => void }) {
  const scale = useSharedValue(1);
  const tilt = useSharedValue(0);
  const burst = useSharedValue(0);
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { rotate: `${tilt.value}deg` }] }));

  function press() {
    if (post.liked) {
      scale.set(withSequence(withTiming(0.75, { duration: 90 }), withSpring(1, { damping: 10 })));
    } else {
      scale.set(withSequence(withTiming(0.65, { duration: 80 }), withSpring(1.4, { damping: 5, stiffness: 280 }), withSpring(1, { damping: 9 })));
      tilt.set(withSequence(withTiming(-16, { duration: 70 }), withTiming(14, { duration: 100 }), withSpring(0, { damping: 6 })));
      burst.set(0);
      burst.set(withTiming(1, { duration: 560, easing: Easing.out(Easing.quad) }));
    }
    onLike(post);
  }

  return (
    <View className="flex-row items-center">
      <Action label={post.liked ? tr('Quitar Me gusta') : tr('Me gusta')} onPress={press}>
        <View style={{ width: ICON, height: ICON }}>
          <Animated.View style={heart}>
            {post.liked ? <LikeHeart size={ICON} /> : <Heart size={ICON} color={GREY} />}
          </Animated.View>
          {Array.from({ length: BURST }, (_, i) => (
            <Spark key={i} progress={burst} angle={(i / BURST) * Math.PI * 2} color={i % 2 ? LIKE : LIKE_LIGHT} />
          ))}
        </View>
      </Action>
      {post.likes > 0 && (
        // más ancho que el número, para acertar con el dedo sin tocar el corazón
        <Pressy label={`${tr('Ver quién ha dado Me gusta')} (${post.likes})`} onPress={onCount} className="-mr-2 min-w-[38px] py-2 pr-4">
          <Animated.Text key={post.likes} entering={FadeInUp.duration(180)}
            style={{ color: '#fff', fontFamily: FONT, fontSize: 16, lineHeight: 27, fontWeight: '700' }}>
            {post.likes}
          </Animated.Text>
        </Pressy>
      )}
    </View>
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

function MenuRow({ icon: Icon, text, danger, onPress }: {
  icon: typeof Flag;
  text: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressy label={text} onPress={onPress}>
      <View className="flex-row items-center gap-3 rounded-2xl bg-white/5 px-4 py-3.5">
        <Icon size={20} color={danger ? '#fca5a5' : '#cbd5e1'} />
        <Text className={`flex-1 text-base font-semibold ${danger ? 'text-red-300' : 'text-white'}`}>{text}</Text>
      </View>
    </Pressy>
  );
}

export function PostCard({ post, index = 0, online, detail, inProfile, onLike, onDeleted, onBlocked }: {
  post: Post;
  index?: number;
  /** su autor está en línea */
  online?: boolean;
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
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [likers, setLikers] = useState(false);
  const open = () => router.push(`/post/${post.id}`);

  async function remove() {
    setMenu(false);
    const accepted = await showDialog({
      title: tr('¿Eliminar la publicación?'),
      message: tr('Se borrará para siempre, con sus comentarios y su foto.'),
      confirmText: tr('Eliminar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (!accepted) return;
    try {
      await deletePost(post.id);
      onDeleted(post.id);
      if (detail) router.back();
    } catch (e) {
      showDialog({ title: tr('No se pudo eliminar'), message: friendlyError(e), danger: true });
    }
  }

  async function block() {
    setMenu(false);
    const accepted = await showDialog({
      title: tr('¿Bloquear a {name}?', { name: post.author.alias }),
      message: tr('No podrá escribirte, enviarte solicitudes ni verte, dejaréis de ser amigos y el chat desaparecerá. ')
        + tr('Puedes desbloquearlo en Perfil > Seguridad.'),
      confirmText: tr('Bloquear'), cancelText: tr('Cancelar'), danger: true, icon: Ban,
    });
    if (!accepted) return;
    try {
      await blockUser(me, post.author);
      onBlocked(post.author.id);
      if (detail) router.back();
    } catch (e) {
      showDialog({ title: tr('No se pudo bloquear'), message: friendlyError(e), danger: true });
    }
  }

  const photo = post.image_url;
  const header = (
    <PostHeader author={post.author} date={ago(post.created_at)} photo={!!photo} online={online}
      onAuthor={inProfile ? undefined : () => router.push(post.mine ? '/profile' : `/player/${post.author.id}`)}>
      <Pressy label={tr('Más opciones')} onPress={() => setMenu(true)}
        className={`h-9 w-9 items-center justify-center rounded-full ${photo ? 'bg-black/50' : 'bg-white/5'}`}>
        <MoreHorizontal size={20} color={photo ? '#fff' : '#94a3b8'} />
      </Pressy>
    </PostHeader>
  );

  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 50).duration(300)}>
      {photo ? <PostImage url={photo}>{header}</PostImage> : header}
      {!!post.content && (
        <Pressy label={post.content} disabled={detail} onPress={open}>
          <Text className={`px-4 text-[16px] leading-6 text-slate-100 ${photo ? 'pb-1 pt-2' : 'pb-3'}`} numberOfLines={detail ? undefined : 8}>{post.content}</Text>
        </Pressy>
      )}

      {/* los tres botones, juntos a la izquierda */}
      <View className="flex-row items-center gap-3 px-2 pt-1.5">
        <LikeButton post={post} onLike={onLike} onCount={() => setLikers(true)} />
        <Action label={tr('Comentar')} onPress={detail ? undefined : open}>
          <MessageCircle size={ICON} color={GREY} />
          {post.comments > 0 && <Text className="text-base font-bold text-white">{post.comments}</Text>}
        </Action>
        <Action label={tr('Enviar a un amigo')} onPress={() => setSharing(true)}>
          <Send size={ICON - 1} color={GREY} />
        </Action>
      </View>
      <Separator />

      <Sheet visible={menu} title={tr('Publicación')} onClose={() => setMenu(false)}>
        <View className="gap-2 px-5 pb-2">
          {post.mine ? (
            <MenuRow icon={Trash2} danger text={tr('Eliminar publicación')} onPress={remove} />
          ) : (
            <>
              <MenuRow icon={Flag} text={tr('Reportar publicación')} onPress={() => { setMenu(false); setReporting(true); }} />
              <MenuRow icon={Ban} danger text={tr('Bloquear a {name}', { name: post.author.alias })} onPress={block} />
            </>
          )}
        </View>
      </Sheet>
      {likers && <LikersSheet post={post.id} onClose={() => setLikers(false)} />}
      {/* se envía dentro de la app, al chat de un amigo */}
      <InviteSheet visible={sharing} onClose={() => setSharing(false)} title={tr('Enviar a un amigo')}
        action={tr('Enviar')} intro={tr('Vas a enviarle en un mensaje la publicación de')} name={post.author.alias}
        empty={tr('Aún no tienes amigos a quienes enviársela.')}
        send={(friend) => sharePost(friend, post.id)} />
      {reporting && (
        <ReportSheet title={tr('Reportar la publicación')} reasons={POST_REPORT_REASONS}
          hint={tr('Se enviará una copia del texto y de la foto para poder revisarla.')}
          send={(reason, details) => reportPost(post.id, reason, details)}
          onClose={() => setReporting(false)}
          onSent={() => showDialog({ title: tr('Reporte enviado'), message: tr('Lo revisaremos.'), icon: Flag })} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  edge: { position: 'absolute', left: 0, right: 0, height: 36 },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, height: 110 },
  shadow: { textShadowColor: '#000000b3', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
});
