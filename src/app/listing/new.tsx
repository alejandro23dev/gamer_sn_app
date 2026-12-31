// Poner algo a la venta en la Tienda. Es una pantalla y no un panel (Sheet): desde un panel, iOS no puede abrir encima el permiso de la galería (lib/windows.ts)
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Camera, Check, DollarSign, ImagePlus, MapPin, PenLine, Tag, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chips } from '@/components/Chips';
import { allowPhotos } from '@/components/Permissions';
import { Text, TextInput } from '@/components/Text';
import { Background, Button, ErrorNote, Field, Header, Pressy, Section } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { success } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { newId } from '@/lib/id';
import { CATEGORIES, CONDITIONS, MAX_PHOTOS, MAX_PRICE, addListing, pickPhotos, type Category, type Condition } from '@/lib/market';
import { colors } from '@/lib/theme';

export default function NewListing() {
  const { session, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<Category>('console');
  const [condition, setCondition] = useState<Condition>('good');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState('');
  const [ships, setShips] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = Number(price);
  const note = !photos.length ? tr('Añade al menos una foto.')
    : title.trim().length < 3 ? tr('El título necesita al menos 3 letras.')
      : !amount ? tr('Ponle un precio.')
        : place.trim().length < 2 ? tr('Di en qué ciudad está.')
          : null;

  async function addPhotos() {
    if (!(await allowPhotos())) return;
    try {
      const picked = await pickPhotos(MAX_PHOTOS - photos.length);
      setPhotos((current) => [...current, ...picked].slice(0, MAX_PHOTOS));
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  function publish() {
    if (note || !session || !profile) return;
    const id = newId();
    addListing({
      id, title: title.trim(), description: description.trim(), price: amount, category, condition, photos, place: place.trim(), ships,
      created_at: new Date().toISOString(),
      seller: {
        id: session.user.id, alias: profile.alias, avatar_icon: profile.avatar_icon, avatar_color: profile.avatar_color,
        pro_until: profile.pro_until, sales: 0,
      },
    });
    success();
    router.replace(`/listing/${id}`);
  }

  return (
    <Background tint="#0f3a4b">
      <Header title={tr('Vender algo')} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <Section title={tr('Fotos')} note={`${photos.length}/${MAX_PHOTOS}`} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
            {photos.map((uri, i) => (
              <View key={uri} className="h-28 w-28 overflow-hidden rounded-2xl bg-white/10">
                <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" />
                {i === 0 && (
                  <Text className="absolute bottom-1.5 left-1.5 overflow-hidden rounded-full bg-night/80 px-2 py-0.5 text-[10px] font-bold text-white">{tr('Portada')}</Text>
                )}
                <View className="absolute right-1.5 top-1.5">
                  <Pressy label={tr('Quitar la foto {i}', { i: i + 1 })} onPress={() => setPhotos(photos.filter((p) => p !== uri))}
                    className="h-7 w-7 items-center justify-center rounded-full bg-night/80">
                    <X size={14} color="#fff" strokeWidth={3} />
                  </Pressy>
                </View>
              </View>
            ))}
            {photos.length < MAX_PHOTOS && (
              <Pressy label={tr('Añadir fotos')} onPress={addPhotos}
                className="h-28 w-28 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-cyan-300/50 bg-cyan-400/10">
                {photos.length ? <ImagePlus size={24} color={colors.cyan} /> : <Camera size={26} color={colors.cyan} />}
                <Text className="text-xs font-bold text-cyan-200">{tr('Añadir fotos')}</Text>
              </Pressy>
            )}
          </ScrollView>

          <Section title={tr('Qué vendes')} />
          <View className="gap-3 px-5">
            <Field icon={PenLine} placeholder={tr('Título: marca, modelo y qué es')} value={title} maxLength={60} autoCapitalize="sentences" onChangeText={setTitle} />
            <Field icon={DollarSign} placeholder={tr('Precio en dólares')} value={price} keyboardType="number-pad" maxLength={String(MAX_PRICE).length}
              onChangeText={(text) => setPrice(text.replace(/\D/g, '').replace(/^0+/, ''))} />
          </View>

          <Section title={tr('Categoría')} />
          <Chips wrap options={CATEGORIES.map((c) => ({ ...c, name: tr(c.name) }))} value={category} onChange={setCategory} />

          <Section title={tr('Estado')} />
          <Chips wrap options={CONDITIONS.map((c) => ({ ...c, name: tr(c.name) }))} value={condition} onChange={setCondition} />

          <Section title={tr('Descripción')} />
          <View className="px-5">
            <TextInput className="rounded-2xl border border-white/10 bg-white/5 px-4"
              style={{ minHeight: 110, color: '#fff', fontSize: 16, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' }}
              placeholder={tr('Qué incluye, cuánto uso tiene y si le falla algo')} placeholderTextColor={colors.muted}
              value={description} onChangeText={setDescription} multiline maxLength={600} />
          </View>

          <Section title={tr('Entrega')} />
          <View className="gap-3 px-5">
            <Field icon={MapPin} placeholder={tr('Ciudad')} value={place} maxLength={40} autoCapitalize="words" onChangeText={setPlace} />
            <Pressy label={tr('También lo envío')} hint={ships ? tr('Activado') : tr('Desactivado')} onPress={() => setShips(!ships)}>
              <View className="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5">
                <Text className="flex-1 text-base font-semibold text-white">{tr('También lo envío')}</Text>
                <View className={`h-7 w-7 items-center justify-center rounded-full border-2 ${ships ? 'border-cyan-300 bg-cyan-400' : 'border-white/25 bg-transparent'}`}>
                  {ships && <Check size={15} color="#0b1020" strokeWidth={3} />}
                </View>
              </View>
            </Pressy>
          </View>

          <View className="gap-2 px-5 pt-6">
            <ErrorNote message={error} />
            <Button title={tr('Publicar anuncio')} icon={Tag} disabled={!!note} onPress={publish} />
            {note && <Text className="text-center text-xs leading-4 text-slate-400">{note}</Text>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Background>
  );
}
