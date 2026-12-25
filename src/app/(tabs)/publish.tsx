// Publicar: la publicación se escribe sobre ella misma, con la forma que tendrá en el muro. Se toca el hueco de arriba
// para elegir una foto o un video (uno, y no es obligatorio) y el texto va debajo. Lo que esté a medias sigue ahí al cambiar de pestaña.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ImagePlus, Send, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { allowPhotos } from '@/components/Permissions';
import { PhotoEdges, PhotoTop, PostHeader, Separator, photoRatio } from '@/components/PostCard';
import { Publishing } from '@/components/Publishing';
import { Text, TextInput } from '@/components/Text';
import { Background, ErrorNote, Header, Pressy } from '@/components/ui';
import { PlayBadge } from '@/components/VideoViewer';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { MAX_POST, photosEnabled, publishPost, type PublishStep } from '@/lib/posts';
import { announcePublished } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import { MAX_VIDEO_SECONDS, pickMedia, type PickedMedia } from '@/lib/video';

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
  const [image, setImage] = useState<PickedMedia | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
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

  async function choose() {
    tap();
    if (!(await allowPhotos())) return;
    setPicking(true); // un video tarda un poco en estar listo después de elegirlo
    try {
      const picked = await pickMedia();
      if (picked) {
        setImage(picked);
        setError(null);
      }
    } catch (e) {
      setError(friendlyError(e));
    }
    setPicking(false);
  }

  async function submit() {
    if (empty) return setError(tr('Escribe algo o añade una foto o un video.'));
    if (!online) return setError(OFFLINE_ERROR);
    Keyboard.dismiss();
    const abort = new AbortController();
    cancel.current = abort;
    setStep(null);
    setBusy(true);
    setError(null);
    try {
      const [post] = await Promise.all([
        publishPost(text, image, setStep, abort.signal),
        new Promise((resolve) => setTimeout(resolve, MIN_SHOWN)),
      ]);
      setText('');
      setImage(null);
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
  const progress = !video || !step ? null
    : step.step === 'shrink' ? tr('Preparando el video…') : tr('Subiendo el video: {n} %', { n: Math.round(step.done * 100) });

  const header = profile && (
    <PostHeader author={profile} date={tr('ahora')} photo={!!image} online>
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
            contentContainerStyle={{ paddingTop: 8, paddingBottom: keyboard ? 8 : tabSpace }}>
            {photosEnabled ? (
              <View className="mb-1">
                <Pressable accessibilityRole="button" disabled={busy || picking} onPress={choose}
                  accessibilityLabel={image ? tr('Cambiar la foto o el video') : tr('Añadir una foto o un video')}>
                  {image ? (
                    <>
                      <Image source={{ uri: image.uri }} contentFit="cover" transition={200}
                        style={{ width: '100%', aspectRatio: photoRatio(image.width, image.height), backgroundColor: '#ffffff0d' }} />
                      <PhotoEdges />
                      {picking ? <Waiting /> : video && <PlayBadge />}
                    </>
                  ) : (
                    <View className="items-center justify-center gap-2 bg-indigo-500/10 pt-12" style={{ width: '100%', aspectRatio: 1.25 }}>
                      <View className="h-16 w-16 items-center justify-center rounded-full bg-indigo-500/30">
                        {picking ? <ActivityIndicator color="#a5b4fc" /> : <ImagePlus size={30} color="#a5b4fc" />}
                      </View>
                      <Text className="text-base font-bold text-white">{tr('Toca para añadir una foto o un video')}</Text>
                      <Text className="px-8 text-center text-xs text-slate-400">
                        {tr('Es opcional. Los videos, de {n} segundos como máximo.', { n: MAX_VIDEO_SECONDS })}
                      </Text>
                    </View>
                  )}
                </Pressable>
                <PhotoTop shade={!!image}>{header}</PhotoTop>
              </View>
            ) : header}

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
      <Publishing visible={busy} detail={progress} onCancel={video ? () => cancel.current?.abort() : undefined} />
    </TabScene>
  );
}
