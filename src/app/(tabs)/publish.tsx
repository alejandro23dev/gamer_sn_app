// Publicar: la publicación se escribe sobre ella misma, con la forma que tendrá en el muro. Se toca el hueco de la foto
// para elegirla (una, y no es obligatoria) y el texto va debajo. Lo que esté a medias sigue ahí al cambiar de pestaña.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ImagePlus, Send, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';

import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { allowPhotos } from '@/components/Permissions';
import { PhotoEdges, PhotoTop, PostHeader, Separator, photoRatio } from '@/components/PostCard';
import { Publishing } from '@/components/Publishing';
import { Text, TextInput } from '@/components/Text';
import { Background, ErrorNote, Header, Pressy } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { success, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { MAX_POST, photosEnabled, pickImage, publishPost, type PickedImage } from '@/lib/posts';
import { announcePublished } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';

/** Lo mínimo que se ve la ventana «Publicando»: solo texto se publica en un instante y sería un parpadeo */
const MIN_SHOWN = 1200;

export default function Publish() {
  const { profile } = useAuth();
  const online = useOnline();
  const tabSpace = useTabSpace();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState<PickedImage | null>(null);
  const [busy, setBusy] = useState(false);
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
    try {
      const picked = await pickImage();
      if (picked) setImage(picked);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function submit() {
    if (empty) return setError(tr('Escribe algo o añade una foto.'));
    if (!online) return setError(OFFLINE_ERROR);
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    try {
      const [post] = await Promise.all([
        publishPost(text, image),
        new Promise((resolve) => setTimeout(resolve, MIN_SHOWN)),
      ]);
      setText('');
      setImage(null);
      success();
      announcePublished(post);
      router.navigate('/');
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  const header = profile && (
    <PostHeader author={profile} date={tr('ahora')} photo={!!image} online>
      {image && !busy && (
        <Pressy label={tr('Quitar la foto')} onPress={() => setImage(null)}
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
          <Pressy label={tr('Publicar')} disabled={busy} onPress={submit}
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
                <Pressable accessibilityRole="button" disabled={busy} onPress={choose}
                  accessibilityLabel={image ? tr('Cambiar la foto') : tr('Añadir una foto')}>
                  {image ? (
                    <>
                      <Image source={{ uri: image.uri }} contentFit="cover" transition={200}
                        style={{ width: '100%', aspectRatio: photoRatio(image.width, image.height), backgroundColor: '#ffffff0d' }} />
                      <PhotoEdges />
                    </>
                  ) : (
                    <View className="items-center justify-center gap-2 bg-indigo-500/10 pt-12" style={{ width: '100%', aspectRatio: 1.25 }}>
                      <View className="h-16 w-16 items-center justify-center rounded-full bg-indigo-500/30">
                        <ImagePlus size={30} color="#a5b4fc" />
                      </View>
                      <Text className="text-base font-bold text-white">{tr('Toca para añadir una foto')}</Text>
                      <Text className="text-xs text-slate-400">{tr('Es opcional: también puedes publicar solo texto.')}</Text>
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
      <Publishing visible={busy} />
    </TabScene>
  );
}
