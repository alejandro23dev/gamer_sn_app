// Tu estado: a qué juegas ahora. Se elige de la lista de juegos, o se quita. Los amigos lo ven en tu perfil y reciben un aviso
// al empezar (es lo mismo que «Estoy jugando» en la pantalla de un juego).
import { Power, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { Field, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useFavorites } from '@/hooks/useFavorites';
import { tr } from '@/lib/i18n';
import { setPending } from '@/lib/local';

/** Se monta al abrirlo (así empieza sin búsqueda) */
export function StatusSheet({ onClose }: { onClose: () => void }) {
  const { session, profile, refreshProfile } = useAuth();
  const { gameById } = useAppData();
  const { byFavorite, ids: favorites } = useFavorites('games');
  const [term, setTerm] = useState('');
  const playing = profile?.current_game_id ?? null;

  // los favoritos primero y, después, por orden alfabético
  const games = useMemo(() => {
    const needle = term.trim().toLowerCase();
    const found = [...gameById.values()].filter((g) => !needle || `${g.title} ${g.genre}`.toLowerCase().includes(needle));
    return found.sort((a, b) => byFavorite(a, b) || a.title.localeCompare(b.title));
    // byFavorite cambia a cada dibujo: lo que importa es la lista de favoritos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameById, term, favorites]);

  async function choose(id: string) {
    // se guarda en el teléfono al instante y se sube cuando haya conexión
    setPending(session!.user.id, 'playing', id);
    onClose();
    await refreshProfile();
  }

  return (
    <Sheet visible title={tr('Tu estado')} onClose={onClose}>
      <View className="gap-3 px-5 pb-2">
        <Text className="text-sm leading-5 text-slate-400">{tr('Elige el juego al que estás jugando. Tus amigos lo verán en tu perfil.')}</Text>
        {!!playing && (
          <Pressy label={tr('Dejar de jugar')} onPress={() => choose('')}>
            <View className="flex-row items-center justify-center gap-2 rounded-2xl bg-red-500/15 py-3">
              <Power size={18} color="#fca5a5" />
              <Text className="text-base font-bold text-red-300">{tr('Dejar de jugar')}</Text>
            </View>
          </Pressy>
        )}
        {profile?.show_online === false && (
          <Text className="text-xs leading-4 text-amber-300">
            {tr('Tienes desactivado «Mostrar en línea»: tus amigos no ven que estás jugando ni reciben el aviso.')}
          </Text>
        )}
        <Field icon={Search} placeholder={tr('Buscar juego o género')} value={term} onChangeText={setTerm} autoCorrect={false} />
        <FlatList
          data={games}
          keyExtractor={(g) => g.id}
          style={{ maxHeight: 320 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text className="py-6 text-center text-sm text-slate-400">{tr('No hay juegos que coincidan.')}</Text>}
          renderItem={({ item: g }) => (
            <Pressy label={g.title} onPress={() => choose(g.id)}>
              <View className={`mb-1.5 flex-row items-center gap-3 rounded-2xl px-3 py-3 ${g.id === playing ? 'bg-emerald-500/20' : 'bg-white/5'}`}>
                <View className="flex-1">
                  <Text className="text-base font-bold text-white" numberOfLines={1}>{g.title}</Text>
                  <Text className="text-xs text-slate-400" numberOfLines={1}>{g.genre}</Text>
                </View>
                {g.id === playing && <Text className="text-xs font-bold text-emerald-300">{tr('Jugando ahora')}</Text>}
              </View>
            </Pressy>
          )}
        />
      </View>
    </Sheet>
  );
}
