// Un anuncio de la Tienda en la cuadrícula: la foto, el precio, qué es y dónde está. También, las piezas que comparte con su pantalla (src/app/listing/[id].tsx)
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Heart, MapPin } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { Pressy } from './ui';
import { tr } from '@/lib/i18n';
import { conditionOf, priceText, toggleSaved, useMarket, type Condition, type Listing, type Photo } from '@/lib/market';

/** Las de muestra son recortes sobre blanco: se ven enteras. Las de la galería llenan el hueco */
export function ListingPhoto({ photo, padding = 0 }: { photo: Photo; padding?: number }) {
  const sample = typeof photo !== 'string';
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', padding: sample ? padding : 0 }]}>
      <Image source={sample ? photo : { uri: photo }} style={{ flex: 1 }} contentFit={sample ? 'contain' : 'cover'} transition={150} />
    </View>
  );
}

export function ConditionBadge({ condition }: { condition: Condition }) {
  const { name, color } = conditionOf(condition);
  return (
    <View className="flex-row items-center gap-1.5 self-start rounded-full bg-night/80 px-2.5 py-1">
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      <Text className="shrink text-[11px] font-bold text-white" numberOfLines={1} maxFontSizeMultiplier={1.1}>{tr(name)}</Text>
    </View>
  );
}

export function SaveButton({ listing, size = 34 }: { listing: Listing; size?: number }) {
  const on = useMarket().saved.includes(listing.id);
  return (
    <Pressy label={tr(on ? 'Quitar {title} de guardados' : 'Guardar {title}', { title: listing.title })} onPress={() => toggleSaved(listing.id)}>
      <View className="items-center justify-center rounded-full border border-white/15 bg-night/80" style={{ width: size, height: size }}>
        <Heart size={size * 0.52} color={on ? '#fb7185' : '#fff'} fill={on ? '#fb7185' : 'transparent'} strokeWidth={2.4} />
      </View>
    </Pressy>
  );
}

export const ListingCard = memo(function ListingCard({ listing, width }: { listing: Listing; width: number }) {
  const { id, title, price, photos, place, condition } = listing;
  return (
    <View style={{ width }}>
      <Pressy label={`${title}. ${priceText(price)}. ${tr(conditionOf(condition).name)}. ${place}`} onPress={() => router.push(`/listing/${id}`)}>
        <View className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
          <View style={{ width: '100%', aspectRatio: 1 }}>
            <ListingPhoto photo={photos[0]} padding={12} />
            <View className="absolute bottom-2 left-2 right-2"><ConditionBadge condition={condition} /></View>
          </View>
          <View className="gap-0.5 p-3">
            <Text className="text-lg font-black text-white" numberOfLines={1}>{priceText(price)}</Text>
            {/* dos líneas siempre: así todas las tarjetas miden lo mismo */}
            <Text className="text-[13px] font-semibold leading-[17px] text-slate-200" numberOfLines={2} style={{ minHeight: 34 }}>{title}</Text>
            <View className="mt-1 flex-row items-center gap-1">
              <MapPin size={12} color="#94a3b8" />
              <Text className="shrink text-xs text-slate-400" numberOfLines={1}>{place}</Text>
            </View>
          </View>
        </View>
      </Pressy>
      <View className="absolute right-2 top-2"><SaveButton listing={listing} /></View>
    </View>
  );
});
