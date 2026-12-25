// Publicar: la publicación se escribe sobre ella misma, con la forma que tendrá en el muro. Se toca el hueco de arriba
// para elegir una foto o un video (uno, y no es obligatorio) y el texto va debajo. Lo que esté a medias sigue ahí al cambiar de pestaña.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ImagePlus, Scissors, Send, UserPlus, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { GameSuggestions } from '@/components/GameMentions';
import { InlineVideo } from '@/components/InlineVideo';
import { allowPhotos } from '@/components/Permissions';
import { PhotoEdges, PhotoTop, PostHeader, Separator, photoRatio } from '@/components/PostCard';
import { Publishing } from '@/components/Publishing';
import { TagSheet } from '@/components/TagSheet';
import { Text, TextInput } from '@/components/Text';
import { Background, ErrorNote, Header, Pressy } from '@/components/ui';
import { VideoTrimmer } from '@/components/VideoTrimmer';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { checkVideos } from '@/lib/autoplay';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { mentionQuery, putMention } from '@/lib/mentions';
import { MAX_POST, photosEnabled, publishPost, type PublishStep } from '@/lib/posts';
import { announcePublished } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import type { Game, Player } from '@/lib/types';
import { MIN_TRIM, cleanTrim, type Trim } from '@/lib/trim';
import { MAX_VIDEO_SECONDS, canTrimVideos, pickMedia, trimVideo, type PickedMedia } from '@/lib/video';

/** Lo mínimo que se ve la ventana «Publicando»: solo texto se publica en un instante y sería un parpadeo */
const MIN_SHOWN = 1200;

/** Mientras se prepara lo que se acaba de elegir, encima de lo que había */
function Waiting() {
  return (
    <View style={StyleSheet.absoluteFill} className="items-center justify-center bg-black/50" pointerEvents="none">
      <ActivityIndicator size="large" color="#fff" />
    </View>
  );
}

export default function Publish() {
  const { profile } = useAuth();
  const online = useOnline();
  const tabSpace = useTabSpace();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [caret, setCaret] = useState(0);
  const [writing, setWriting] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [image, setImage] = useState<PickedMedia | null>(null);
  /** el amigo etiquetado */
  const [friend, setFriend] = useState<Player | null>(null);
  const [tagging, setTagging] = useState(false);
  const [picking, setPicking] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [busy, setBusy] = useState(false);
  /** se ha tocado Publicar y falta aceptar las normas */
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<PublishStep | null>(null);
  const cancel = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const empty = !text.trim() && !image;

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

  // al escribir «#» sale la lista de juegos para mencionar uno
  const { gameById } = useAppData();
  const mention = writing && !busy ? mentionQuery(text, caret, gameById.values()) : null;
  const playing = profile?.current_game_id;
  const favorites = profile?.favorite_games;
  const myGames = useMemo(() => [...(playing ? [playing] : []), ...(favorites ?? [])], [playing, favorites]);
  // la lista quita sitio: que se siga viendo lo que se escribe
  const choosing = !!mention;
  useEffect(() => {
    if (!choosing) return;
    const timer = setTimeout(showText, 60);
    return () => clearTimeout(timer);
  }, [choosing]);

  function write(next: string) {
    // dónde ha quedado el cursor: lo que hay detrás de él no ha cambiado. El aviso del teléfono (onSelectionChange) puede llegar tarde
    let same = 0;
    while (same < Math.min(text.length, next.length) && text[text.length - 1 - same] === next[next.length - 1 - same]) same++;
    setCaret(next.length - Math.min(same, Math.max(0, text.length - caret)));
    setText(next);
  }

  function putGame(game: Game) {
    if (!mention) return;
    const next = putMention(text, mention.hash, caret, game.title);
    if (next.text.length > MAX_POST) return setError(tr('No cabe: el texto tiene {n} caracteres como máximo.', { n: MAX_POST }));
    setText(next.text);
    setCaret(next.caret);
    // cuando el texto nuevo ya está puesto
    setTimeout(() => input.current?.setSelection?.(next.caret, next.caret), 50); // en la web no existe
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
    setPicking(true);
    setImage(await trimVideo(image, cleanTrim(trim, image.duration)));
    setPicking(false);
  }

  function submit() {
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
        publishPost(text, image, friend?.id, setStep, abort.signal),
        new Promise((resolve) => setTimeout(resolve, MIN_SHOWN)),
      ]);
      setText('');
      setImage(null);
      setFriend(null);
      success();
      announcePublished(post);
      router.navigate('/');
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
  const progress = !video || !step ? null
    : step.step === 'shrink' ? tr('Preparando el video…') : tr('Subiendo el video: {n} %', { n: Math.round(step.done * 100) });

  const header = profile && (
    <PostHeader author={profile} friend={friend} date={tr('ahora')} photo={!!image} online friendOnline={online && friend?.is_online}
      onFriend={() => setTagging(true)}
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
      )}>
      {image && !busy && (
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
          <Pressy label={tr('Publicar')} disabled={busy || picking} onPress={submit}
            className={`h-10 min-w-[112px] flex-row items-center justify-center gap-2 rounded-full bg-indigo-500 px-4 ${empty ? 'opacity-50' : ''}`}>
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
                <Pressable accessibilityRole="button" disabled={busy || picking} onPress={choose}
                  accessible={!video} accessibilityLabel={image ? tr('Cambiar la foto o el video') : tr('Añadir una foto o un video')}>
                  {image ? (
                    <>
                      <Image source={{ uri: image.uri }} contentFit="cover" transition={200}
                        style={{ width: '100%', aspectRatio: photoRatio(image.width, image.height), backgroundColor: '#ffffff0d' }} />
                      {!video && <PhotoEdges />}
                    </>
                  ) : (
                    <View className="items-center justify-center gap-2 bg-indigo-500/10 pt-12" style={{ width: '100%', aspectRatio: 1.25 }}>
                      <View className="h-16 w-16 items-center justify-center rounded-full bg-indigo-500/30">
                        {picking ? <ActivityIndicator color="#a5b4fc" /> : <ImagePlus size={30} color="#a5b4fc" />}
                      </View>
                      <Text className="text-base font-bold text-white">{tr('Toca para añadir una foto o un video')}</Text>
                      <Text className="px-8 text-center text-xs text-slate-400">
                        {canTrimVideos
                          ? tr('Es opcional. De un video se publican {n} segundos como máximo: puedes recortarlo.', { n: MAX_VIDEO_SECONDS })
                          : tr('Es opcional. Los videos, de {n} segundos como máximo.', { n: MAX_VIDEO_SECONDS })}
                      </Text>
                    </View>
                  )}
                </Pressable>
                {/* mientras se elige o se publica no se reproduce: el teléfono necesita el decodificador para prepararlo */}
                {image?.video && (
                  <InlineVideo url={image.video} cover={image.uri} trim={image.trim} enabled={!busy && !picking}
                    onOpen={() => { if (canTrim) setTrimming(true); }} openHint={canTrim ? tr('Mantén pulsado para recortarlo') : ''}>
                    <PhotoEdges />
                  </InlineVideo>
                )}
                {canTrim && !busy && !picking && (
                  <View className="absolute bottom-3 left-3">
                    <Pressy label={tr('Recortar el video')} onPress={() => setTrimming(true)}>
                      <View className="h-9 flex-row items-center gap-2 rounded-full bg-black/60 px-3.5">
                        <Scissors size={16} color="#fff" />
                        <Text className="text-sm font-bold text-white">{tr('Recortar')}</Text>
                      </View>
                    </Pressy>
                  </View>
                )}
                {image && picking && <Waiting />}
                <PhotoTop shade={!!image}>{header}</PhotoTop>
              </View>
            ) : header}

            <TextInput ref={input}
              // las mismas medidas que el texto de una publicación
              style={{
                minHeight: 80, color: '#f1f5f9', fontSize: 16, lineHeight: 24,
                paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, textAlignVertical: 'top',
              }}
              placeholder={tr('¿Qué quieres compartir?')} placeholderTextColor={colors.muted}
              onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
              onFocus={() => { clearTimeout(leaving.current); setWriting(true); }}
              // al tocar un juego de la lista se puede perder el foco: que siga ahí hasta que se elija
              onBlur={() => { leaving.current = setTimeout(() => setWriting(false), 300); }}
              value={text} onChangeText={write} multiline scrollEnabled={false} maxLength={MAX_POST} editable={!busy}
              onContentSizeChange={() => keyboard && showText()} />
            <View className="flex-row justify-between gap-3 px-4 pt-1">
              <Text className="shrink text-xs text-slate-500" numberOfLines={1}>{tr('Escribe # para mencionar un juego')}</Text>
              <Text className="text-xs text-slate-500">{text.length}/{MAX_POST}</Text>
            </View>
            <Separator />
          </ScrollView>
          {mention && (
            <View style={{ marginBottom: keyboard ? 0 : tabSpace }}>
              <GameSuggestions query={mention.query} first={myGames} onPick={putGame} />
            </View>
          )}
        </KeyboardAvoidingView>
      </Background>
      {trimming && image?.video && canTrim && (
        <VideoTrimmer url={image.video} cover={image.uri} duration={image.duration!} trim={image.trim}
          onDone={cut} onClose={() => setTrimming(false)} />
      )}
      {tagging && <TagSheet onPick={setFriend} onClose={() => setTagging(false)} />}
      <Publishing visible={busy} rules={asking ? { onAccept: publish, onCancel: () => setAsking(false) } : undefined} detail={progress} onCancel={video ? () => cancel.current?.abort() : undefined} />
    </TabScene>
  );
}
