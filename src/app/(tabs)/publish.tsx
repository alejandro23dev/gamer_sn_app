// Publicar: la publicación se escribe sobre ella misma, con la forma que tendrá en el muro. Se toca el hueco de arriba
// para elegir una foto o un video (uno, y no es obligatorio) y el texto va debajo. Lo que esté a medias sigue ahí al cambiar de pestaña.
// Al tocar Publicar se va por detrás (lib/publishing.ts) y esta pantalla queda libre.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Gamepad2, ImagePlus, Scissors, Send, Smartphone, UserPlus, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { EdgeLoader } from '@/components/EdgeLoader';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { InlineVideo } from '@/components/InlineVideo';
import { allowPhotos } from '@/components/Permissions';
import { PhotoEdges, PhotoTop, PostHeader, Separator, photoRatio, videoRatio } from '@/components/PostCard';
import { PickerSheet } from '@/components/Sheet';
import { TagSheet } from '@/components/TagSheet';
import { Text, TextInput } from '@/components/Text';
import { Background, Button, ErrorNote, Header, Pressy } from '@/components/ui';
import { VideoFramer } from '@/components/VideoFramer';
import { VideoTrimmer } from '@/components/VideoTrimmer';
import { VideoWeight } from '@/components/VideoWeight';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { checkVideos } from '@/lib/autoplay';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { frameStyle, isClip, type Frame } from '@/lib/frame';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { MAX_POST, photosEnabled, type PostGame } from '@/lib/posts';
import { onReturned, releaseVideo, returnedDraft, startPublishing, usePublishing, type Draft } from '@/lib/publishing';
import { colors } from '@/lib/theme';
import type { Player } from '@/lib/types';
import { MIN_TRIM, cleanTrim, type Trim } from '@/lib/trim';
import { MAX_VIDEO_SECONDS, canFrameVideos, canTrimVideos, compressVideo, frameVideo, pickMedia, trimVideo, type PickedMedia } from '@/lib/video';
import { qualitiesOf, videoSize, weightOf, type Side } from '@/lib/videoSize';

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
        <EdgeLoader label={tr('Comprimiendo el video…')} />
        <Text className="text-base font-black text-white">{tr('Comprimiendo el video…')}</Text>
      </View>
      <Pressy label={tr('Cancelar')} onPress={onCancel} className="h-9 items-center justify-center rounded-full bg-white/15 px-5">
        <Text className="text-sm font-bold text-white">{tr('Cancelar')}</Text>
      </Pressy>
    </View>
  );
}

export default function Publish() {
  const { profile, session } = useAuth();
  const publishing = usePublishing();
  const online = useOnline();
  const tabSpace = useTabSpace();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [start] = useState(returnedDraft); // lo que se quiso cambiar antes de abrir esta pantalla
  const [text, setText] = useState(start?.text ?? '');
  const [image, setImage] = useState<PickedMedia | null>(start?.media ?? null);
  /** el amigo etiquetado */
  const [friend, setFriend] = useState<Player | null>(start?.friend ?? null);
  const [tagging, setTagging] = useState(false);
  /** el juego etiquetado */
  const [game, setGame] = useState<PostGame | null>(start?.game ?? null);
  const [choosingGame, setChoosingGame] = useState(false);
  const [picking, setPicking] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [framing, setFraming] = useState(false);
  /** se está comprimiendo el video: con esto se cancela */
  const [compressing, setCompressing] = useState<AbortController | null>(null);
  const working = picking || !!compressing;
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

  const written = useRef<{ any: boolean; compressing: AbortController | null }>({ any: false, compressing: null });
  useEffect(() => {
    written.current = { any: !empty || working, compressing };
  }, [empty, working, compressing]);

  function fill(draft: Draft) {
    setText(draft.text);
    setImage(draft.media);
    setFriend(draft.friend);
    setGame(draft.game);
    setError(null);
  }
  // no se pudo publicar y se quiere cambiar: vuelve aquí
  useEffect(() => onReturned({
    busy: () => written.current.any,
    fill: (draft) => {
      written.current.compressing?.abort();
      fill(draft);
    },
  }), []);

  // el video comprimido se borra al cambiarlo o quitarlo
  const compressed = image?.compressed?.uri;
  useEffect(() => () => releaseVideo(compressed), [compressed]);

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

  async function choose() {
    tap();
    if (!(await allowPhotos())) return;
    setPicking(true); // un video tarda un poco en estar listo después de elegirlo
    try {
      const picked = await pickMedia();
      if (picked) {
        setImage(picked);
        setError(null);
        if (picked.trim) setTrimming(true); // demasiado largo: hay que elegir un trozo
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
    const next = await trimVideo(image, cleanTrim(trim, image.duration));
    setImage(next);
    setPicking(false);
    if (side) await compress(next, side); // ya se había comprimido: el trozo nuevo, al mismo tamaño
  }

  async function reframe(frame?: Frame) {
    setFraming(false);
    if (!image || frame?.at === image.frame?.at) return; // sigue igual
    const side = image.compressed?.side;
    setPicking(true);
    try {
      const next = await frameVideo(image, frame);
      setImage(next);
      setPicking(false);
      // cortado puede que ya no llegue a 1080p
      if (side) await compress(next, qualitiesOf(next).some((q) => q.side === side) ? side : 720);
    } catch (e) {
      setError(friendlyError(e));
      setPicking(false);
    }
  }

  async function compress(media: PickedMedia, side: Side) {
    const abort = new AbortController();
    setCompressing(abort);
    setError(null);
    setImage({ ...media, compressed: undefined });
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
    // la que está pendiente sale encima de la barra de pestañas, con sus botones
    if (publishing) return setError(publishing.running ? tr('Espera a que termine la otra publicación.') : tr('Antes, reintenta o descarta la publicación pendiente.'));
    Keyboard.dismiss();
    if (!startPublishing(session!.user.id, { text, media: image, friend, game })) return;
    fill({ text: '', media: null, friend: null, game: null });
    router.navigate('/home');
  }

  const video = !!image?.video;
  const upright = !video || isClip(image.width / image.height);
  const canTrim = canTrimVideos && video && (image?.duration ?? 0) > MIN_TRIM * 2;

  // el que ya es 9:16 no tiene nada que encuadrar. Entero, su forma es la de la portada
  const frame = !video || !canFrameVideos ? undefined
    : image.frame ?? (upright ? undefined : { ratio: image.width / image.height, at: 0.5 });

  const header = profile && (
    <PostHeader author={profile} friend={friend} game={game} date={tr('ahora')} photo={!!image} online friendOnline={online && friend?.is_online}
      onFriend={() => setTagging(true)} onGame={() => setChoosingGame(true)}
      beside={friend ? (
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
      besideGame={game ? (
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
      {image && !compressing && (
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
        <Header title={tr('Nueva publicación')} subtitle={tr('Así se verá en el muro')} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView ref={scroller} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: 8 }}
            scrollEventThrottle={200} onScroll={checkVideos} onContentSizeChange={checkVideos}>
            {photosEnabled ? (
              <View className="mb-1">
                <Pressable accessibilityRole="button" disabled={working} onPress={choose}
                  accessible={!video} accessibilityLabel={image ? tr('Cambiar la foto o el video') : tr('Añadir una foto o un video')}>
                  {image ? (
                    <>
                      <Image source={{ uri: image.uri }} contentFit="cover" transition={200}
                        style={{ width: '100%', aspectRatio: (video ? videoRatio : photoRatio)(image.width, image.height), backgroundColor: '#ffffff0d' }} />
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
                          ? tr('Es opcional. Sube el video como lo hayas grabado: en vertical (9:16) es como mejor se ve. Dura {n} segundos como máximo y aquí lo recortas.', { n: MAX_VIDEO_SECONDS })
                          : tr('Es opcional. Sube el video como lo hayas grabado: en vertical (9:16) es como mejor se ve. Dura {n} segundos como máximo.', { n: MAX_VIDEO_SECONDS })}
                      </Text>
                    </View>
                  )}
                </Pressable>
                {/* mientras se elige o se comprime no se reproduce: el teléfono necesita el decodificador para prepararlo */}
                {image?.video && (
                  <InlineVideo url={image.compressed?.uri ?? image.video} cover={image.uri} trim={image.compressed ? undefined : image.trim} enabled={!working}
                    // comprimido ya viene cortado
                    frame={image.frame && !image.compressed ? frameStyle(image.frame) : undefined}
                    onOpen={() => { if (canTrim) setTrimming(true); }} openHint={canTrim ? tr('Mantén pulsado para recortarlo') : ''}>
                    <PhotoEdges />
                  </InlineVideo>
                )}
                {!working && (
                  <View className="absolute bottom-3 left-3 flex-row gap-2" pointerEvents="box-none">
                    {canTrim && (
                      <Pressy label={tr('Recortar el video')} onPress={() => setTrimming(true)}>
                        <View className="h-9 flex-row items-center gap-2 rounded-full bg-black/60 px-3.5">
                          <Scissors size={16} color="#fff" />
                          <Text className="text-sm font-bold text-white">{tr('Recortar')}</Text>
                        </View>
                      </Pressy>
                    )}
                    {frame && (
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
            {image?.video && <VideoWeight media={image} disabled={working} onCompress={(side) => compress(image, side)} />}
            {!upright && (
              <View className="mx-4 mt-2 flex-row items-center gap-3 px-3.5">
                <Smartphone size={18} color="#a5b4fc" />
                <Text className="flex-1 text-xs text-slate-300">{tr('Se publica con la forma en que lo grabaste. Para que luzca más, te recomendamos grabar en vertical (9:16).')}</Text>
              </View>
            )}

            <TextInput
              // las mismas medidas que el texto de una publicación
              style={{
                minHeight: 80, color: '#f1f5f9', fontSize: 16, lineHeight: 24,
                paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, textAlignVertical: 'top',
              }}
              placeholder={tr('¿Qué quieres compartir?')} placeholderTextColor={colors.muted}
              value={text} onChangeText={setText} multiline scrollEnabled={false} maxLength={MAX_POST}
              onContentSizeChange={() => keyboard && showText()} />
            <Text className="px-4 pt-1 text-right text-xs text-slate-500">{text.length}/{MAX_POST}</Text>
            <Separator />
          </ScrollView>
          {/* siempre a la vista: encima de la barra de pestañas o, al escribir, del teclado */}
          <View className="pt-2" style={{ paddingBottom: keyboard ? 8 : tabSpace }}>
            <ErrorNote message={error} />
            {/* sin nada que publicar se ve apagado, pero al tocarlo dice qué falta */}
            <View className="px-4" style={{ opacity: empty && !working ? 0.5 : 1 }}>
              <Button title={tr('Publicar')} icon={Send} disabled={working || tooHeavy} onPress={submit} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Background>
      {trimming && image?.video && canTrim && (
        <VideoTrimmer url={image.video} cover={image.uri} duration={image.duration!} trim={image.trim}
          onDone={cut} onClose={() => setTrimming(false)} />
      )}
      {framing && image?.video && frame && (
        <VideoFramer url={image.video} trim={image.trim} frame={frame} onDone={reframe} onClose={() => setFraming(false)} />
      )}
      {tagging && <TagSheet onPick={setFriend} onClose={() => setTagging(false)} />}
      <PickerSheet visible={choosingGame} title={tr('Etiquetar un juego')} options={games} selected={game?.id ?? ''}
        onSelect={(id) => setGame(gameById.get(id) ?? null)} onClose={() => setChoosingGame(false)} />
    </TabScene>
  );
}
