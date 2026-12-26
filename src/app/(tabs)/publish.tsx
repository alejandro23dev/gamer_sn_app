// Publicar: la publicación se escribe sobre ella misma, con la forma que tendrá en el muro. Se toca el hueco de arriba
// para elegir una foto o un video (uno, y no es obligatorio) y el texto va debajo. Lo que esté a medias sigue ahí al cambiar de pestaña.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Gamepad2, ImagePlus, Scissors, Send, Smartphone, UserPlus, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { InlineVideo } from '@/components/InlineVideo';
import { allowPhotos } from '@/components/Permissions';
import { PhotoEdges, PhotoTop, PostHeader, Separator, photoRatio } from '@/components/PostCard';
import { PlayLoader } from '@/components/PlayLoader';
import { Publishing } from '@/components/Publishing';
import { PickerSheet } from '@/components/Sheet';
import { TagSheet } from '@/components/TagSheet';
import { Text, TextInput } from '@/components/Text';
import { Background, ErrorNote, Header, Pressy } from '@/components/ui';
import { VideoFramer } from '@/components/VideoFramer';
import { VideoTrimmer } from '@/components/VideoTrimmer';
import { VideoWeight } from '@/components/VideoWeight';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { checkVideos } from '@/lib/autoplay';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { CLIP, frameStyle, type Frame } from '@/lib/frame';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { MAX_POST, photosEnabled, publishPost, type PostGame, type PublishStep } from '@/lib/posts';
import { announcePublished } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import type { Player } from '@/lib/types';
import { MIN_TRIM, cleanTrim, type Trim } from '@/lib/trim';
import { MAX_VIDEO_SECONDS, canTrimVideos, compressVideo, frameVideo, pickMedia, trimVideo, type PickedMedia } from '@/lib/video';
import { videoSize, weightOf, type Side } from '@/lib/videoSize';

/** Lo mínimo que se ve la ventana «Publicando»: solo texto se publica en un instante y sería un parpadeo */
const MIN_SHOWN = 1200;
/** Lo que tarda en irse la ventana de recortar. En iOS no se puede abrir otra hasta entonces */
const CLOSED = 500;

/** Mientras se prepara lo que se acaba de elegir, encima de lo que había */
function Waiting() {
  return (
    <View style={StyleSheet.absoluteFill} className="items-center justify-center bg-black/50" pointerEvents="none">
      <ActivityIndicator size="large" color="#fff" />
    </View>
  );
}

/** Mientras se comprime el video, encima de él. Un video largo tarda: se puede dejar */
function Compressing({ onCancel }: { onCancel: () => void }) {
  return (
    <View style={StyleSheet.absoluteFill} className="items-center justify-center gap-2 bg-black/70 pt-12">
      <View className="items-center" accessible accessibilityRole="progressbar" accessibilityLabel={tr('Comprimiendo el video…')} accessibilityLiveRegion="polite">
        <PlayLoader size={72} />
        <Text className="text-base font-black text-white">{tr('Comprimiendo el video…')}</Text>
      </View>
      <Pressy label={tr('Cancelar')} onPress={onCancel} className="h-9 items-center justify-center rounded-full bg-white/15 px-5">
        <Text className="text-sm font-bold text-white">{tr('Cancelar')}</Text>
      </Pressy>
    </View>
  );
}

export default function Publish() {
  const { profile } = useAuth();
  const online = useOnline();
  const tabSpace = useTabSpace();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState<PickedMedia | null>(null);
  /** el amigo etiquetado */
  const [friend, setFriend] = useState<Player | null>(null);
  const [tagging, setTagging] = useState(false);
  /** el juego etiquetado */
  const [game, setGame] = useState<PostGame | null>(null);
  const [choosingGame, setChoosingGame] = useState(false);
  const [picking, setPicking] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [framing, setFraming] = useState(false);
  /** el video es nuevo, no es 9:16 y está cortado por el centro: falta que se elija el encuadre, después de recortarlo */
  const unframed = useRef(false);
  /** se está comprimiendo el video: con esto se cancela */
  const [compressing, setCompressing] = useState<AbortController | null>(null);
  const working = picking || !!compressing;
  const [busy, setBusy] = useState(false);
  /** se ha tocado Publicar y falta aceptar las normas */
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<PublishStep | null>(null);
  const cancel = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const empty = !text.trim() && !image;
  // solo se publican videos ligeros: si no lo es, antes hay que comprimirlo o recortarlo
  const size = image?.video ? videoSize(image) : undefined;
  const tooHeavy = size !== undefined && weightOf(size) !== 'light';

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // el texto queda debajo de la foto: con el teclado abierto se sube para que se vea lo que se escribe
  const showText = () => scroller.current?.scrollToEnd({ animated: true });
  useEffect(() => {
    if (!keyboard) return;
    const timer = setTimeout(showText, 60);
    return () => clearTimeout(timer);
  }, [keyboard]);

  // primero, a lo que se está jugando y los favoritos
  const { gameById } = useAppData();
  const playing = profile?.current_game_id;
  const favorites = profile?.favorite_games;
  const games = useMemo(() => {
    const mine = new Set([playing, ...(favorites ?? [])]);
    return [...gameById.values()]
      .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || a.title.localeCompare(b.title))
      .map((g) => ({ code: g.id, name: g.title }));
  }, [gameById, playing, favorites]);

  function askFrame() {
    if (!unframed.current) return;
    unframed.current = false;
    setFraming(true);
  }

  function stopTrimming() {
    setTrimming(false);
    setTimeout(askFrame, CLOSED);
  }

  async function choose() {
    tap();
    if (!(await allowPhotos())) return;
    setPicking(true); // un video tarda un poco en estar listo después de elegirlo
    try {
      const picked = await pickMedia();
      if (picked) {
        setImage(picked);
        setError(null);
        unframed.current = !!picked.frame;
        if (picked.trim) setTrimming(true); // demasiado largo: hay que elegir un trozo
        else askFrame();
      }
    } catch (e) {
      setError(friendlyError(e));
    }
    setPicking(false);
  }

  async function cut(trim: Trim) {
    setTrimming(false);
    if (!image?.duration) return;
    const side = image.compressed?.side;
    setPicking(true);
    const [next] = await Promise.all([
      trimVideo(image, cleanTrim(trim, image.duration)),
      new Promise((resolve) => setTimeout(resolve, unframed.current ? CLOSED : 0)),
    ]);
    setImage(next);
    setPicking(false);
    if (side) await compress(next, side); // ya se había comprimido: el trozo nuevo, al mismo tamaño
    askFrame();
  }

  async function reframe(frame: Frame) {
    setFraming(false);
    if (!image || frame.at === image.frame?.at) return; // sigue igual
    const side = image.compressed?.side;
    setPicking(true);
    try {
      const next = await frameVideo(image, frame);
      setImage(next);
      setPicking(false);
      if (side) await compress(next, side);
    } catch (e) {
      setError(friendlyError(e));
      setPicking(false);
    }
  }

  async function compress(media: PickedMedia, side: Side) {
    const abort = new AbortController();
    setCompressing(abort);
    setError(null);
    setImage({ ...media, compressed: undefined }); // el que hubiera se borra al empezar
    try {
      setImage(await compressVideo(media, side, abort.signal));
      success();
    } catch (e) {
      if (!abort.signal.aborted) setError(friendlyError(e));
    }
    setCompressing(null);
  }

  function submit() {
    if (tooHeavy) return;
    if (empty) return setError(tr('Escribe algo o añade una foto o un video.'));
    if (!online) return setError(OFFLINE_ERROR);
    Keyboard.dismiss();
    setError(null);
    setAsking(true);
  }

  async function publish() {
    setAsking(false);
    const abort = new AbortController();
    cancel.current = abort;
    setStep(null);
    setBusy(true);
    setError(null);
    try {
      const [post] = await Promise.all([
        publishPost(text, image, { friend: friend?.id, game: game?.id }, setStep, abort.signal),
        new Promise((resolve) => setTimeout(resolve, MIN_SHOWN)),
      ]);
      setText('');
      setImage(null);
      setFriend(null);
      setGame(null);
      success();
      announcePublished(post);
      router.navigate('/home');
    } catch (e) {
      // cancelada: lo escrito y el video siguen ahí
      if (!abort.signal.aborted) {
        checkSessionError(e);
        setError(friendlyError(e));
      }
    }
    setBusy(false);
  }

  const video = !!image?.video;
  const canTrim = canTrimVideos && video && (image?.duration ?? 0) > MIN_TRIM * 2;

  const header = profile && (
    <PostHeader author={profile} friend={friend} game={game} date={tr('ahora')} photo={!!image} online friendOnline={online && friend?.is_online}
      onFriend={() => setTagging(true)} onGame={() => setChoosingGame(true)}
      beside={busy ? undefined : friend ? (
        <Pressy label={tr('Quitar a {name}', { name: friend.alias })} onPress={() => setFriend(null)}
          className={`h-7 w-7 items-center justify-center rounded-full ${image ? 'bg-black/50' : 'bg-white/10'}`}>
          <X size={15} color="#fff" />
        </Pressy>
      ) : (
        <Pressy label={tr('Etiquetar a un amigo')} onPress={() => { Keyboard.dismiss(); setTagging(true); }}
          className={`h-7 flex-row items-center gap-1.5 rounded-full px-2.5 ${image ? 'bg-black/50' : 'bg-white/10'}`}>
          <UserPlus size={14} color="#fff" />
          <Text className="text-xs font-bold text-white" numberOfLines={1}>{tr('Etiquetar amigo')}</Text>
        </Pressy>
      )}
      besideGame={busy ? undefined : game ? (
        // el círculo es pequeño, pero alrededor también se puede tocar; no separa el juego del nombre
        <Pressy label={tr('Quitar el juego {game}', { game: game.title })} onPress={() => setGame(null)}
          style={{ marginVertical: -7 }} className="h-7 w-7 items-center justify-center">
          <View className={`h-4 w-4 items-center justify-center rounded-full ${image ? 'bg-black/50' : 'bg-white/10'}`}>
            <X size={11} color="#fff" />
          </View>
        </Pressy>
      ) : games.length > 0 && (
        <Pressy label={tr('Etiquetar un juego')} onPress={() => { Keyboard.dismiss(); setChoosingGame(true); }}
          className={`my-1 h-7 flex-row items-center gap-1.5 rounded-full px-2.5 ${image ? 'bg-black/50' : 'bg-white/10'}`}>
          <Gamepad2 size={14} color="#fff" />
          <Text className="text-xs font-bold text-white" numberOfLines={1}>{tr('Etiquetar juego')}</Text>
        </Pressy>
      )}>
      {image && !busy && !compressing && (
        <Pressy label={video ? tr('Quitar el video') : tr('Quitar la foto')} onPress={() => setImage(null)}
          className="h-9 w-9 items-center justify-center rounded-full bg-black/50">
          <X size={20} color="#fff" />
        </Pressy>
      )}
    </PostHeader>
  );

  return (
    <TabScene name="publish">
      <Background tint="#1b1f4b">
        <Header title={tr('Nueva publicación')} subtitle={tr('Así se verá en el muro')} right={(
          <Pressy label={tr('Publicar')} disabled={busy || working || tooHeavy} onPress={submit}
            className={`h-10 min-w-[112px] flex-row items-center justify-center gap-2 rounded-full bg-indigo-500 px-4 ${empty || working || tooHeavy ? 'opacity-50' : ''}`}>
            <Send size={17} color="#fff" />
            <Text className="text-base font-bold text-white">{tr('Publicar')}</Text>
          </Pressy>
        )} />
        <ErrorNote message={error} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView ref={scroller} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: keyboard ? 8 : tabSpace }}
            scrollEventThrottle={200} onScroll={checkVideos} onContentSizeChange={checkVideos}>
            {photosEnabled ? (
              <View className="mb-1">
                <Pressable accessibilityRole="button" disabled={busy || working} onPress={choose}
                  accessible={!video} accessibilityLabel={image ? tr('Cambiar la foto o el video') : tr('Añadir una foto o un video')}>
                  {image ? (
                    <>
                      <Image source={{ uri: image.uri }} contentFit="cover" transition={200}
                        style={{ width: '100%', aspectRatio: video ? CLIP : photoRatio(image.width, image.height), backgroundColor: '#ffffff0d' }} />
                      {!video && <PhotoEdges />}
                    </>
                  ) : (
                    <View className="items-center justify-center gap-2 bg-indigo-500/10 pt-16" style={{ width: '100%', aspectRatio: 1.25 }}>
                      <View className="h-16 w-16 items-center justify-center rounded-full bg-indigo-500/30">
                        {picking ? <ActivityIndicator color="#a5b4fc" /> : <ImagePlus size={30} color="#a5b4fc" />}
                      </View>
                      <Text className="text-base font-bold text-white">{tr('Toca para añadir una foto o un video')}</Text>
                      <Text className="px-8 text-center text-xs text-slate-400">
                        {canTrimVideos
                          ? tr('Es opcional. Los videos se publican en vertical (9:16) y duran {n} segundos como máximo: aquí los ajustas.', { n: MAX_VIDEO_SECONDS })
                          : tr('Es opcional. Los videos, en vertical (9:16) y de {n} segundos como máximo.', { n: MAX_VIDEO_SECONDS })}
                      </Text>
                    </View>
                  )}
                </Pressable>
                {/* mientras se elige o se publica no se reproduce: el teléfono necesita el decodificador para prepararlo */}
                {image?.video && (
                  <InlineVideo url={image.compressed?.uri ?? image.video} cover={image.uri} trim={image.compressed ? undefined : image.trim} enabled={!busy && !working}
                    // comprimido ya viene cortado
                    frame={image.frame && !image.compressed ? frameStyle(image.frame) : undefined}
                    onOpen={() => { if (canTrim) setTrimming(true); }} openHint={canTrim ? tr('Mantén pulsado para recortarlo') : ''}>
                    <PhotoEdges />
                  </InlineVideo>
                )}
                {!busy && !working && (
                  <View className="absolute bottom-3 left-3 flex-row gap-2" pointerEvents="box-none">
                    {canTrim && (
                      <Pressy label={tr('Recortar el video')} onPress={() => setTrimming(true)}>
                        <View className="h-9 flex-row items-center gap-2 rounded-full bg-black/60 px-3.5">
                          <Scissors size={16} color="#fff" />
                          <Text className="text-sm font-bold text-white">{tr('Recortar')}</Text>
                        </View>
                      </Pressy>
                    )}
                    {image?.frame && (
                      <Pressy label={tr('Encuadrar el video')} onPress={() => setFraming(true)}>
                        <View className="h-9 flex-row items-center gap-2 rounded-full bg-black/60 px-3.5">
                          <Smartphone size={16} color="#fff" />
                          <Text className="text-sm font-bold text-white">{tr('Encuadre')}</Text>
                        </View>
                      </Pressy>
                    )}
                  </View>
                )}
                {image && picking && <Waiting />}
                {compressing && <Compressing onCancel={() => compressing.abort()} />}
                <PhotoTop shade={!!image}>{header}</PhotoTop>
              </View>
            ) : header}
            {image?.video && <VideoWeight media={image} disabled={busy || working} onCompress={(side) => compress(image, side)} />}

            <TextInput
              // las mismas medidas que el texto de una publicación
              style={{
                minHeight: 80, color: '#f1f5f9', fontSize: 16, lineHeight: 24,
                paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, textAlignVertical: 'top',
              }}
              placeholder={tr('¿Qué quieres compartir?')} placeholderTextColor={colors.muted}
              value={text} onChangeText={setText} multiline scrollEnabled={false} maxLength={MAX_POST} editable={!busy}
              onContentSizeChange={() => keyboard && showText()} />
            <Text className="px-4 pt-1 text-right text-xs text-slate-500">{text.length}/{MAX_POST}</Text>
            <Separator />
          </ScrollView>
        </KeyboardAvoidingView>
      </Background>
      {trimming && image?.video && canTrim && (
        <VideoTrimmer url={image.video} cover={image.uri} duration={image.duration!} trim={image.trim}
          onDone={cut} onClose={stopTrimming} />
      )}
      {framing && image?.video && image.frame && (
        <VideoFramer url={image.video} trim={image.trim} frame={image.frame} onDone={reframe} onClose={() => setFraming(false)} />
      )}
      {tagging && <TagSheet onPick={setFriend} onClose={() => setTagging(false)} />}
      <PickerSheet visible={choosingGame} title={tr('Etiquetar un juego')} options={games} selected={game?.id ?? ''}
        onSelect={(id) => setGame(gameById.get(id) ?? null)} onClose={() => setChoosingGame(false)} />
      <Publishing visible={busy} rules={asking ? { onAccept: publish, onCancel: () => setAsking(false) } : undefined} step={video ? step ?? { step: 'shrink' } : undefined} onCancel={video ? () => cancel.current?.abort() : undefined} />
    </TabScene>
  );
}
