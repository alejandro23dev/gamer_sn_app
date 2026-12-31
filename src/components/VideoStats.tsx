// Tus videos ordenados por lo que se elija, con una barra que los compara entre ellos, y los totales arriba
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Clapperboard, Eye, Flame, Heart, MessageCircle, Plus, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chips } from './Chips';
import { short } from './PostCard';
import { Text } from './Text';
import { Button, Empty, Pressy } from './ui';
import { ago } from '@/lib/dates';
import { lang, locale, tr } from '@/lib/i18n';
import { hits, sortedBy, totalOf, type Count, type VideoStat } from '@/lib/stats';
import { colors } from '@/lib/theme';

const COUNTS: { key: Count; name: string; icon: LucideIcon }[] = [
  { key: 'views', name: tr('Visualizaciones'), icon: Eye },
  // en inglés, en plural: la traducción de «Me gusta» es la del botón
  { key: 'likes', name: lang === 'es' ? tr('Me gusta') : 'Likes', icon: Heart },
  { key: 'comments', name: tr('Comentarios'), icon: MessageCircle },
];
type Order = Count | 'hits';
const ORDERS: { key: Order; name: string; icon: LucideIcon }[] = [...COUNTS, { key: 'hits', name: tr('Con más pegada'), icon: Flame }];

function Total({ name, icon: Icon, value }: { name: string; icon: LucideIcon; value: number }) {
  return (
    <View className="flex-1 gap-1 rounded-3xl border border-white/10 bg-white/5 p-3.5" accessible accessibilityLabel={`${name}: ${value.toLocaleString(locale)}`}>
      <Icon size={17} color="#94a3b8" />
      <Text className="text-2xl font-black text-white" numberOfLines={1} adjustsFontSizeToFit>{short(value)}</Text>
      <Text className="text-[11px] font-semibold text-slate-400" numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
    </View>
  );
}

/** Cuánto tiene, comparado con el que más tiene */
function Meter({ icon: Icon, value, max }: { icon: LucideIcon; value: number; max: number }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon size={14} color="#94a3b8" />
      <View className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <View className="h-2 rounded-full" style={{ width: `${max ? (value / max) * 100 : 0}%`, minWidth: value ? 8 : 0, backgroundColor: colors.cyan }} />
      </View>
      <Text className="min-w-[38px] text-right text-base font-black text-white" maxFontSizeMultiplier={1.2}>{short(value)}</Text>
    </View>
  );
}

function Row({ video, place, shown, most, hit }: {
  video: VideoStat;
  place: number;
  /** las cuentas que se comparan */
  shown: Count[];
  most: Record<Count, number>;
  hit: boolean;
}) {
  const title = video.content.trim() || video.game || tr('Video sin texto');
  const rest = COUNTS.filter((c) => !shown.includes(c.key));
  return (
    <Pressy label={`${place}. ${title}. ${COUNTS.map((c) => `${c.name}: ${video[c.key]}`).join('. ')}${hit ? `. ${tr('Con más pegada')}` : ''}`}
      onPress={() => router.push(`/post/${video.id}`)}>
      <View className="flex-row gap-3 rounded-3xl border border-white/10 bg-white/5 p-3">
        <View className="h-24 w-[68px] overflow-hidden rounded-2xl bg-white/10">
          {!!video.cover && <Image source={{ uri: video.cover }} style={{ flex: 1 }} contentFit="cover" />}
          <View className="absolute left-1 top-1 h-6 min-w-[24px] items-center justify-center rounded-full bg-night/80 px-1.5">
            <Text className="text-xs font-black text-white" maxFontSizeMultiplier={1}>{place}</Text>
          </View>
          {hit && (
            <View className="absolute bottom-1 right-1 h-6 w-6 items-center justify-center rounded-full bg-night/80">
              <Flame size={14} color="#fbbf24" fill="#fbbf24" />
            </View>
          )}
        </View>
        <View className="flex-1 justify-between py-0.5">
          <Text className="text-[15px] font-bold leading-5 text-white" numberOfLines={shown.length > 1 ? 1 : 2}>{title}</Text>
          <View className="gap-1">
            {COUNTS.filter((c) => shown.includes(c.key)).map((c) => <Meter key={c.key} icon={c.icon} value={video[c.key]} max={most[c.key]} />)}
          </View>
          <View className="flex-row items-center gap-3">
            {rest.map(({ key, icon: Icon }) => (
              <View key={key} className="flex-row items-center gap-1">
                <Icon size={12} color="#94a3b8" />
                <Text className="text-xs text-slate-400" maxFontSizeMultiplier={1.2}>{short(video[key])}</Text>
              </View>
            ))}
            <Text className="flex-1 text-right text-xs text-slate-400" numberOfLines={1} maxFontSizeMultiplier={1.2}>{ago(video.created_at)}</Text>
          </View>
        </View>
      </View>
    </Pressy>
  );
}

export function VideoStats({ videos }: { videos: VideoStat[] }) {
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Order>('views');
  const strong = useMemo(() => hits(videos), [videos]);
  const list = useMemo(() => (order === 'hits' ? strong : sortedBy(videos, order)), [videos, strong, order]);
  const most = useMemo(() => {
    const top = (count: Count) => Math.max(0, ...videos.map((v) => v[count]));
    return { views: top('views'), likes: top('likes'), comments: top('comments') };
  }, [videos]);

  if (!videos.length) {
    return (
      <View className="gap-2 px-5 pt-4">
        <Empty icon={Clapperboard} text={tr('Cuando publiques videos, aquí verás cómo les va.')} />
        <Button title={tr('Crear una publicación')} icon={Plus} onPress={() => router.navigate('/publish')} />
      </View>
    );
  }
  return (
    <FlatList showsVerticalScrollIndicator={false} data={list} keyExtractor={(v) => v.id} initialNumToRender={8}
      contentContainerStyle={{ gap: 10, paddingBottom: insets.bottom + 24 }}
      renderItem={({ item, index }) => (
        <View className="px-5">
          <Row video={item} place={index + 1} shown={order === 'hits' ? ['views', 'likes'] : [order]} most={most} hit={strong.includes(item)} />
        </View>
      )}
      ListHeaderComponent={
        <View className="gap-4 pb-1.5 pt-1">
          <View className="flex-row gap-2.5 px-5">
            {COUNTS.map((c) => <Total key={c.key} name={c.name} icon={c.icon} value={totalOf(videos, c.key)} />)}
          </View>
          <Chips options={ORDERS} value={order} onChange={setOrder} />
          {order === 'hits' && strong.length > 0 && (
            <Text className="px-5 text-[13px] leading-[18px] text-slate-400">
              {tr('Superan tu media de visualizaciones y también la de Me gusta: a los jugadores les gustó lo que vieron.')}
            </Text>
          )}
        </View>
      }
      ListEmptyComponent={<Empty icon={Flame} text={tr('Aún no hay ninguno. Aquí saldrán los videos que superen tu media de visualizaciones y también la de Me gusta.')} />} />
  );
}
