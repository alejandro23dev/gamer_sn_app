// La Tienda: equipo de juego usado que venden otros jugadores, lo que has guardado y tus anuncios. Por ahora es una maqueta sin base de datos (lib/market.ts)
import { router } from 'expo-router';
import { Heart, Plus, Search, SlidersHorizontal, Store, Tag } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';

import { Chips } from '@/components/Chips';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { ListingCard } from '@/components/ListingCard';
import { Sheet } from '@/components/Sheet';
import { Background, Button, Empty, Field, Header, Pressy, Section, Segmented } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { tr } from '@/lib/i18n';
import { ALL_ICON, CATEGORIES, CONDITIONS, SORTS, findListings, useMarket, type Category, type Condition, type Sort } from '@/lib/market';
import { useTourTabs } from '@/lib/tour';

const TABS = ['Comprar', 'Guardados', 'Mis anuncios'] as const;
const GAP = 12;

const sell = () => router.push('/listing/new');

export default function Market() {
  const tabSpace = useTabSpace();
  const { width } = useWindowDimensions();
  const me = useAuth().session?.user.id;
  const { listings, saved } = useMarket();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Comprar');
  useTourTabs('market', setTab);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [condition, setCondition] = useState<Condition | null>(null);
  const [sort, setSort] = useState<Sort>('Más recientes');
  const [filtering, setFiltering] = useState(false);

  const columns = width > 900 ? 4 : width > 600 ? 3 : 2;
  const cell = (width - 40 - (columns - 1) * GAP) / columns;
  const buying = tab === 'Comprar';

  const list = useMemo(() => {
    if (tab === 'Guardados') return saved.flatMap((id) => listings.find((l) => l.id === id) ?? []);
    if (tab === 'Mis anuncios') return listings.filter((l) => l.seller.id === me);
    return findListings(listings, { query, category, condition, sort });
  }, [tab, listings, saved, me, query, category, condition, sort]);

  const filtered = condition !== null || sort !== 'Más recientes';
  function clear() {
    setQuery('');
    setCategory(null);
    setCondition(null);
  }

  return (
    <TabScene name="market">
      <Background tint="#0f3a4b">
        <Header title={tr('Tienda')} subtitle={tr('Compra y vende equipo de juego usado')} right={(
          <Pressy label={tr('Vender algo')} onPress={sell} className="h-10 w-10 items-center justify-center rounded-full bg-indigo-500">
            <Plus color="#fff" size={22} />
          </Pressy>
        )} />
        <View className="pb-3">
          <Segmented options={TABS} value={tab} onChange={setTab} tour="market" />
        </View>
        {buying && (
          <>
            <View className="flex-row items-center gap-2 px-5 pb-3">
              <View className="flex-1">
                <Field icon={Search} placeholder={tr('Consola, mando, pieza…')} value={query} onChangeText={setQuery} returnKeyType="search" />
              </View>
              <Pressy label={tr('Ordenar y filtrar')} onPress={() => setFiltering(true)}
                className={`h-14 w-14 items-center justify-center rounded-2xl border ${filtered ? 'border-cyan-300/60 bg-cyan-400/15' : 'border-white/10 bg-white/5'}`}>
                <SlidersHorizontal size={20} color={filtered ? '#22d3ee' : '#fff'} />
              </Pressy>
            </View>
            <View className="pb-3">
              <Chips value={category ?? 'all'} onChange={(key) => setCategory(key === 'all' ? null : key)}
                options={[{ key: 'all' as const, name: tr('Todo'), icon: ALL_ICON }, ...CATEGORIES.map((c) => ({ ...c, name: tr(c.name) }))]} />
            </View>
          </>
        )}
        <FlatList showsVerticalScrollIndicator={false}
          key={`${columns}-${tab}`}
          data={list}
          numColumns={columns}
          initialNumToRender={6}
          windowSize={7}
          keyExtractor={(l) => l.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: tabSpace, gap: GAP }}
          renderItem={({ item }) => <ListingCard listing={item} width={cell} />}
          ListEmptyComponent={
            tab === 'Guardados' ? <Empty icon={Heart} text={tr('Toca el corazón de un anuncio para guardarlo aquí.')} />
              : buying ? (
                <View className="gap-2">
                  <Empty icon={Store} text={tr('No hay anuncios que coincidan.')} />
                  <Button title={tr('Ver todos')} variant="ghost" onPress={clear} />
                </View>
              ) : (
                <View className="gap-2">
                  <Empty icon={Tag} text={tr('¿Tienes equipo que ya no usas? Ponlo a la venta y otro jugador le dará uso.')} />
                  <Button title={tr('Vender algo')} icon={Plus} onPress={sell} />
                </View>
              )
          } />

        <Sheet visible={filtering} title={tr('Ordenar y filtrar')} onClose={() => setFiltering(false)}>
          <Section title={tr('Orden')} />
          <Chips wrap options={SORTS.map((key) => ({ key, name: tr(key) }))} value={sort} onChange={setSort} />
          <Section title={tr('Estado')} />
          <Chips wrap value={condition ?? 'all'} onChange={(key) => setCondition(key === 'all' ? null : key)}
            options={[{ key: 'all' as const, name: tr('Cualquiera') }, ...CONDITIONS.map((c) => ({ ...c, name: tr(c.name) }))]} />
          <View className="px-5 pt-6">
            <Button title={list.length === 1 ? tr('Ver 1 anuncio') : tr('Ver {n} anuncios', { n: list.length })} onPress={() => setFiltering(false)} />
          </View>
        </Sheet>
      </Background>
    </TabScene>
  );
}
