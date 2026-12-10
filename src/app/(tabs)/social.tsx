import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { Check, ChevronDown, Search, UserPlus, Users, Wifi, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { PlatformPicker } from '@/components/platforms';
import { PlayerRow } from '@/components/PlayerRow';
import { RowsSkeleton } from '@/components/Skeleton';
import { PickerSheet } from '@/components/Sheet';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { COUNTRIES, LANGUAGES, countryName, flag, languageName } from '@/lib/places';
import { isPro } from '@/lib/pro';
import { Background, Empty, ErrorNote, Field, Header, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { byPresence, friendAction, unwrap } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { tourRef, tourScroll, useTourView } from '@/lib/tour';
import type { Player } from '@/lib/types';
import { useCached } from '@/hooks/useCached';

const TABS = ['Amigos', 'En línea', 'Solicitudes', 'Buscar'] as const;
type Tab = (typeof TABS)[number];

function Round({ onPress, label, children, tone = 'bg-white/10' }: {
  onPress: () => void;
  label: string;
  children: React.ReactNode;
  tone?: string;
}) {
  return (
    <Pressy label={label} onPress={onPress} className={`h-10 w-10 items-center justify-center rounded-full ${tone}`}>
      {children}
    </Pressy>
  );
}

function FilterChip({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressy style={{ flex: 1 }} label={`Filtrar por ${label}`} onPress={onPress}>
      <View className={`flex-row items-center justify-between rounded-full border px-4 py-2.5 ${value ? 'border-cyan-400 bg-cyan-400/10' : 'border-white/10 bg-white/5'}`}>
        <Text className="flex-1 text-sm font-semibold text-white" numberOfLines={1}>{value || label}</Text>
        <ChevronDown size={16} color="#94a3b8" />
      </View>
    </Pressy>
  );
}

export default function Social() {
  const { session, profile } = useAuth();
  const { friendships, people, ready, syncError, refresh } = useAppData();
  const me = session!.user.id;
  const tabSpace = useTabSpace();
  const [chosen, setTab] = useState<Tab>('Amigos');
  const tab = (useTourView('/social') as Tab | undefined) ?? chosen;
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [country, setCountry] = useState('');
  const [language, setLanguage] = useState('');
  const [platform, setPlatform] = useState('');
  const [picker, setPicker] = useState<'country' | 'language' | null>(null);
  const online = useOnline();
  const searching = term.length >= 2 || !!country || !!language || !!platform;

  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const otherId = (f: { requester_id: string; addressee_id: string }) =>
    f.requester_id === me ? f.addressee_id : f.requester_id;
  const friendshipWith = (id: string) => friendships.find((f) => otherId(f) === id);

  const filters = `${term}|${country}|${language}|${platform}`;

  // Amigos y solicitudes salen de la copia local; en línea y la búsqueda, del servidor
  const { data, error, reload } = useCached(
    'discover',
    async () => {
      const connected = unwrap(
        await supabase.from('player_status').select('*').eq('is_online', true).neq('id', me)
          .order('is_pro', { ascending: false }).order('alias').limit(100),
      ) as Player[];
      let found: Player[] = [];
      if (searching) {
        // Filtros de plataforma, país e idioma (principal o secundario)
        const players = () => {
          // los PRO salen primero y, dentro de cada grupo, quien está en línea
          let query = supabase.from('player_status').select('*').neq('id', me)
            .order('is_pro', { ascending: false }).order('is_online', { ascending: false }).limit(50);
          if (platform) query = query.eq('platform', platform);
          if (country) query = query.eq('country', country);
          if (language) query = query.or(`lang_primary.eq.${language},lang_secondary.eq.${language}`);
          return query;
        };
        if (term.length < 2) {
          found = unwrap(await players()) as Player[];
        } else {
          // Se busca por alias, gamertag de Xbox, ID de PSN o nombre de Steam
          const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
          const [byAlias, byAccount] = await Promise.all([
            players().ilike('alias', like),
            supabase.from('linked_accounts').select('user_id').ilike('external_name', like).neq('user_id', me).limit(30),
          ]);
          const first = unwrap(byAlias) as Player[];
          const extra = (unwrap(byAccount) as { user_id: string }[])
            .map((r) => r.user_id)
            .filter((id) => !first.some((p) => p.id === id));
          found = extra.length ? [...first, ...(unwrap(await players().in('id', extra)) as Player[])] : first;
          found.sort((a, b) => Number(isPro(b)) - Number(isPro(a)));
        }
      }
      return { online: connected, found, query: filters };
    },
    { deps: filters },
  );

  async function act(action: () => Promise<void>) {
    try {
      setActionError(null);
      await action();
      await refresh();
      await reload();
    } catch (e) {
      setActionError(friendlyError(e));
    }
  }

  const related = friendships.flatMap((f) => people.get(otherId(f)) ?? []);
  const accepted = related.filter((p) => friendshipWith(p.id)?.status === 'accepted').sort(byPresence);
  const incoming = related.filter((p) => {
    const f = friendshipWith(p.id);
    return f?.status === 'pending' && f.addressee_id === me;
  });
  const outgoing = related.filter((p) => {
    const f = friendshipWith(p.id);
    return f?.status === 'pending' && f.requester_id === me;
  });

  const addButton = (p: Player) =>
    friendshipWith(p.id) ? null : (
      <Round label={`Añadir a ${p.alias}`} tone="bg-indigo-500" onPress={() => act(() => friendAction(me, 'friend-request', p.id, p))}>
        <UserPlus size={18} color="#fff" />
      </Round>
    );

  const list = (players: Player[], right?: (p: Player) => React.ReactNode) =>
    players.map((p, i) => <PlayerRow key={p.id} player={p} index={i} right={right?.(p)} />);

  return (
    <TabScene name="social">
    <Background tint="#0e2a47">
      <Header title="Social" subtitle={`Amigos en línea: ${accepted.filter((p) => p.is_online).length}`} />
      <View ref={tourRef('social-tabs')} collapsable={false} className="mx-5 mb-4 flex-row rounded-full bg-white/5 p-1">
        {TABS.map((t) => (
          <Pressy key={t} style={{ flex: 1 }} label={t} onPress={() => setTab(t)}
            className={`items-center rounded-full py-2 ${tab === t ? 'bg-indigo-500' : ''}`}>
            <Text className={`text-xs font-bold ${tab === t ? 'text-white' : 'text-slate-400'}`}>
              {t}{t === 'Solicitudes' && incoming.length ? ` (${incoming.length})` : ''}
            </Text>
          </Pressy>
        ))}
      </View>

      <ScrollView ref={tourScroll('/social')} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: tabSpace }}>
        <ErrorNote message={actionError ?? (tab === 'En línea' || tab === 'Buscar' ? error : syncError)} />
        {!ready && !syncError && (tab === 'Amigos' || tab === 'Solicitudes') && <RowsSkeleton count={6} />}
        {!data && !error && tab === 'En línea' && <RowsSkeleton count={6} />}

        {ready && tab === 'Amigos' &&
          (accepted.length ? list(accepted) : <Empty icon={Users} text="Aún no tienes amigos. Usa Buscar para encontrarlos." />)}

        {data && tab === 'En línea' &&
          (data.online.length ? list(data.online, addButton) : <Empty icon={Wifi} text="No hay otros jugadores conectados." />)}

        {ready && tab === 'Solicitudes' && (
          <>
            {list(incoming, (p) => (
              <View className="flex-row gap-2">
                <Round label="Aceptar" tone="bg-emerald-600" onPress={() => act(() => friendAction(me, 'friend-accept', p.id))}>
                  <Check size={18} color="#fff" />
                </Round>
                <Round label="Rechazar" onPress={() => act(() => friendAction(me, 'friend-reject', p.id))}>
                  <X size={18} color="#fff" />
                </Round>
              </View>
            ))}
            {outgoing.length > 0 && <Section title="Enviadas" />}
            {list(outgoing, (p) => (
              <Round label="Cancelar" onPress={() => act(() => friendAction(me, 'friend-remove', p.id))}>
                <X size={18} color="#fff" />
              </Round>
            ))}
            {!incoming.length && !outgoing.length && <Empty icon={UserPlus} text="No tienes solicitudes pendientes." />}
          </>
        )}

        {tab === 'Buscar' && (
          <>
            <View ref={tourRef('social-search')} collapsable={false}>
              <View className="px-5 pb-3">
                <Field icon={Search} placeholder="Alias, gamertag, PSN ID o Steam" value={query} onChangeText={setQuery} />
              </View>
              <View className="px-5 pb-3">
                {/* tocar otra vez la elegida quita el filtro */}
                <PlatformPicker value={platform} mine={profile?.platform}
                  onChange={(key) => setPlatform((current) => (current === key ? '' : key))} />
              </View>
              <View className="flex-row gap-2 px-5 pb-3">
                <FilterChip label="País" value={country ? `${flag(country)} ${countryName(country)}` : ''} onPress={() => setPicker('country')} />
                <FilterChip label="Idioma" value={languageName(language)} onPress={() => setPicker('language')} />
              </View>
            </View>
            {!online ? (
              <Empty icon={Search} text="La búsqueda necesita conexión." />
            ) : searching && data?.query !== filters && !error ? (
              <RowsSkeleton count={4} />
            ) : searching && data?.found.length ? (
              list(data.found, addButton)
            ) : (
              <Empty icon={Search} text={searching ? 'Sin resultados.' : 'Escribe 2 caracteres o elige plataforma, país o idioma.'} />
            )}
          </>
        )}
      </ScrollView>
      <PickerSheet
        visible={!!picker}
        title={picker === 'country' ? 'Buscar por país' : 'Buscar por idioma'}
        options={picker === 'country' ? COUNTRIES : LANGUAGES}
        flags={picker === 'country'}
        noneLabel="Cualquiera"
        selected={picker === 'country' ? country : language}
        onSelect={picker === 'country' ? setCountry : setLanguage}
        onClose={() => setPicker(null)}
      />
    </Background>
    </TabScene>
  );
}
