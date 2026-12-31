// Un anuncio de la Tienda: sus fotos, el precio, cómo está, quién lo vende y otros parecidos
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, MapPin, MessageCircle, Package, ShieldCheck, Star, Store, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { showDialog } from '@/components/Dialog';
import { ConditionBadge, ListingCard, ListingPhoto, SaveButton } from '@/components/ListingCard';
import { Text } from '@/components/Text';
import { Background, Button, Empty, Pressy, Section } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { ago } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { categoryOf, priceText, removeListing, useMarket, type Photo, type Seller } from '@/lib/market';

const back = () => (router.canGoBack() ? router.back() : router.replace('/market'));

function Gallery({ photos, width, height }: { photos: Photo[]; width: number; height: number }) {
  const [page, setPage] = useState(0);
  return (
    <View className="bg-white">
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => setPage(Math.round(nativeEvent.contentOffset.x / width))}>
        {photos.map((photo, i) => (
          <View key={i} style={{ width, height }} accessible accessibilityRole="image" accessibilityLabel={tr('Foto {i} de {n}', { i: i + 1, n: photos.length })}>
            <ListingPhoto photo={photo} padding={28} />
          </View>
        ))}
      </ScrollView>
      {photos.length > 1 && (
        <View className="absolute bottom-9 left-0 right-0 flex-row justify-center gap-1.5" pointerEvents="none">
          {photos.map((_, i) => (
            <View key={i} className="h-2 rounded-full" style={{ width: i === page ? 20 : 8, backgroundColor: i === page ? '#6366f1' : '#0f172a40' }} />
          ))}
        </View>
      )}
    </View>
  );
}

function SellerRow({ seller, mine }: { seller: Seller; mine: boolean }) {
  return (
    <View className="mx-5 flex-row items-center gap-3 rounded-3xl border border-white/10 bg-white/5 p-4">
      <Avatar icon={seller.avatar_icon} color={seller.avatar_color} size={52} player={seller} />
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-black text-white" numberOfLines={1}>{mine ? tr('Tú') : seller.alias}</Text>
        <Text className="text-xs text-slate-400">
          {!seller.sales ? tr('Aún no ha vendido nada') : seller.sales === 1 ? tr('1 venta') : tr('{n} ventas', { n: seller.sales })}
        </Text>
      </View>
      {seller.rating !== undefined && (
        <View className="flex-row items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1.5" accessible
          accessibilityLabel={tr('Valoración: {n} de 5', { n: seller.rating })}>
          <Star size={14} color="#fbbf24" fill="#fbbf24" />
          <Text className="text-sm font-black text-amber-200">{seller.rating.toFixed(1)}</Text>
        </View>
      )}
    </View>
  );
}

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const me = useAuth().session?.user.id;
  const { listings } = useMarket();
  const listing = listings.find((l) => l.id === id);

  const backButton = (
    <Pressy label={tr('Volver')} onPress={back} className="h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-night/80">
      <ChevronLeft color="#fff" size={24} />
    </Pressy>
  );

  if (!listing) {
    return (
      <Background>
        <View className="px-4" style={{ paddingTop: insets.top + 8 }}>{backButton}</View>
        <View className="flex-1 justify-center"><Empty icon={Store} text={tr('Este anuncio ya no está disponible.')} /></View>
      </Background>
    );
  }

  const mine = listing.seller.id === me;
  const category = categoryOf(listing.category);
  const similar = listings.filter((l) => l.id !== listing.id && l.category === listing.category).slice(0, 6);
  const footer = Math.max(insets.bottom, 12);

  async function remove() {
    const accepted = await showDialog({
      title: tr('¿Quitar este anuncio?'), message: tr('Dejará de verse en la Tienda.'),
      confirmText: tr('Quitar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (!accepted) return;
    back();
    removeListing(listing!.id);
  }

  // cuando haya base de datos, abrirá el chat con el vendedor
  const contact = () => showDialog({
    title: tr('Es una muestra'), icon: Store,
    message: tr('Este anuncio es inventado, para ver cómo queda la Tienda. Aquí se abrirá el chat con el vendedor.'),
  });

  return (
    <Background tint="#0f3a4b">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: footer + 88 }}>
        <View className="bg-white" style={{ paddingTop: insets.top }}>
          <Gallery photos={listing.photos} width={width} height={Math.min(width * 0.9, 420)} />
        </View>
        <View className="-mt-6 rounded-t-[28px] bg-night pt-5">
          <View className="gap-2 px-5">
            <Text className="text-[32px] font-black leading-[38px] text-white">{priceText(listing.price)}</Text>
            <Text className="text-xl font-bold leading-[26px] text-white">{listing.title}</Text>
            <View className="mt-1 flex-row flex-wrap gap-2">
              <View className="rounded-full border border-white/10 bg-white/5"><ConditionBadge condition={listing.condition} /></View>
              <View className="flex-row items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <category.icon size={12} color="#94a3b8" />
                <Text className="text-[11px] font-bold text-slate-200">{tr(category.name)}</Text>
              </View>
            </View>
            <View className="mt-2 gap-2">
              <View className="flex-row items-center gap-2">
                <MapPin size={16} color="#94a3b8" />
                <Text className="flex-1 text-sm text-slate-300">{listing.place} · {ago(listing.created_at)}</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Package size={16} color="#94a3b8" />
                <Text className="flex-1 text-sm text-slate-300">{listing.ships ? tr('En mano o por envío') : tr('Solo en mano')}</Text>
              </View>
            </View>
          </View>

          {!!listing.description && (
            <>
              <Section title={tr('Descripción')} />
              <Text className="px-5 text-[15px] leading-[22px] text-slate-200">{listing.description}</Text>
            </>
          )}

          <Section title={tr('Quién lo vende')} />
          <SellerRow seller={listing.seller} mine={mine} />

          {!mine && (
            <View className="mx-5 mt-4 flex-row gap-3 rounded-3xl border border-cyan-400/25 bg-cyan-400/10 p-4">
              <ShieldCheck size={22} color="#22d3ee" />
              <Text className="flex-1 text-[13px] leading-[19px] text-slate-200">
                {tr('Queda en un sitio público, prueba el equipo antes de pagar y no mandes dinero por adelantado.')}
              </Text>
            </View>
          )}

          {similar.length > 0 && (
            <>
              <Section title={tr('Parecidos')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
                {similar.map((l) => <ListingCard key={l.id} listing={l} width={156} />)}
              </ScrollView>
            </>
          )}
        </View>
      </ScrollView>

      <View className="absolute left-0 right-0 flex-row justify-between px-4" style={{ top: insets.top + 8 }} pointerEvents="box-none">
        {backButton}
        <SaveButton listing={listing} size={44} />
      </View>

      <View className="absolute bottom-0 left-0 right-0 border-t border-white/10 bg-night px-5 pt-3" style={{ paddingBottom: footer }}>
        {mine
          ? <Button title={tr('Quitar el anuncio')} icon={Trash2} variant="danger" onPress={remove} />
          : <Button title={tr('Escribir al vendedor')} icon={MessageCircle} onPress={contact} />}
      </View>
    </Background>
  );
}
