import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { router } from 'expo-router';
import { DoorOpen, Plus, Search } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FavoriteButton } from '@/components/FavoriteButton';
import { ProLock } from '@/components/ProLock';
import { RoomCard } from '@/components/RoomCard';
import { RoomForm } from '@/components/RoomForm';
import { GridSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Background, Button, Empty, ErrorNote, Field, Header, Pressy, Segmented } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useFavorites } from '@/hooks/useFavorites';
import { useRooms } from '@/hooks/useRooms';
import { isPro } from '@/lib/pro';
import { ROOM_PRICE, matchesRoom } from '@/lib/rooms';
import { tr } from '@/lib/i18n';
import { useTourTabs } from '@/lib/tour';

const TABS = ['Mis Salas', 'Otras Salas'] as const;

export default function Rooms() {
  const { byFavorite } = useFavorites();
  const tabSpace = useTabSpace();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mis Salas');
  useTourTabs('rooms', setTab);
  // tuyas: las que administras o en las que estás. Otras: tus invitaciones y, si eres PRO, las públicas de los demás
  // (el servidor solo se las manda a un PRO; aquí también se quitan las que quedaran guardadas de antes)
  const own = tab === 'Mis Salas';
  const pro = isPro(useAuth().profile);
  const locked = !own && !pro;
  const [creating, setCreating] = useState(false);
  const columns = width > 600 ? 5 : 3;
  const cell = (width - 40 - (columns - 1) * 10) / columns;

  const term = query.trim().toLowerCase();
  // al servidor se le pregunta cuando se deja de teclear
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term), 350);
    return () => clearTimeout(timer);
  }, [term]);

  const base = useRooms();
  const found = useRooms(search);
  const rooms = new Map(
    [...(base.data?.rooms ?? []), ...((search && found.data?.rooms) || [])].map((r) => [r.id, r]),
  );
  const list = [...rooms.values()]
    .filter((r) => r.is_member === own && (pro || r.is_member || r.invited) && matchesRoom(r, term))
    // primero tus favoritas y tus invitaciones, y después las que tienen más gente
    .sort((a, b) => byFavorite(a, b) || Number(b.invited) - Number(a.invited)
      || b.online - a.online || b.members - a.members || a.title.localeCompare(b.title));
  const price = base.data?.price ?? ROOM_PRICE;

  return (
    <TabScene name="rooms">
    <Background>
      <Header title={tr('Salas')} subtitle={tr('Únete a una o crea la tuya')} right={(
        <Pressy label={tr('Crear sala')} onPress={() => setCreating(true)}
          className="h-10 w-10 items-center justify-center rounded-full bg-indigo-500">
          <Plus color="#fff" size={22} />
        </Pressy>
      )} />
      <View className="pb-3">
        <Segmented options={TABS} value={tab} onChange={setTab} tour="rooms" />
      </View>
      <View className="px-5 pb-3">
        <Field icon={Search} placeholder={tr('Buscar sala o tipo de juego')} value={query} onChangeText={setQuery} />
      </View>
      <ErrorNote message={base.error ?? found.error} />
      <FlatList showsVerticalScrollIndicator={false}
        key={`${columns}-${tab}`}
        data={list}
        numColumns={columns}
        initialNumToRender={12}
        windowSize={7}
        keyExtractor={(r) => r.id}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: tabSpace, gap: 14 }}
        ListFooterComponent={locked ? (
          <View className="pt-2">
            <ProLock text={tr('Hazte PRO para ver y buscar las salas de los demás jugadores. Aquí verás las salas a las que te inviten.')} />
          </View>
        ) : undefined}
        ListEmptyComponent={
          locked ? undefined : !base.data && !base.error ? (
            <View style={{ marginHorizontal: -20 }}><GridSkeleton columns={columns} cell={cell} /></View>
          ) : term ? (
            <Empty icon={DoorOpen} text={tr('No hay salas que coincidan.')} />
          ) : own ? (
            <View className="gap-2">
              <Empty icon={DoorOpen} text={tr('Todavía no estás en ninguna sala.')} />
              <Button title={tr('Crear sala')} icon={Plus} onPress={() => setCreating(true)} />
            </View>
          ) : (
            <Empty icon={DoorOpen} text={tr('No hay otras salas todavía.')} />
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 11) * 40)} style={{ width: cell }}>
            <Pressy label={item.title} onPress={() => router.push(`/room/${item.id}`)}>
              <RoomCard room={item} width={cell} />
              <Text className="mt-1.5 text-xs font-semibold text-slate-200" numberOfLines={1}>{item.title}</Text>
            </Pressy>
            <View className="absolute right-1.5 top-1.5">
              <FavoriteButton item={item} />
            </View>
          </Animated.View>
        )}
      />
      {creating && (
        <RoomForm price={price} onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            base.reload();
            router.push(`/room/${id}`);
          }} />
      )}
    </Background>
    </TabScene>
  );
}
