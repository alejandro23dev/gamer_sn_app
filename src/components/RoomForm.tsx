// Panel para crear una sala o configurar la tuya. Se monta solo mientras está abierto
import { Check, DoorOpen, PenLine } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { RoomCard } from './RoomCard';
import { RoomPromotion } from './RoomPromotion';
import { Sheet } from './Sheet';
import { Text, TextInput } from './Text';
import { Button, ErrorNote, Field, Pressy, Section, Segmented } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { newId } from '@/lib/id';
import { readCache, writeCache } from '@/lib/local';
import {
  MAX_GENRES, ROOM_COLORS, ROOM_DAYS, ROOM_GENRES, ROOM_ICONS, createRoom, updateRoom,
} from '@/lib/rooms';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import type { Player, Room, RoomInput } from '@/lib/types';
import { tr } from '@/lib/i18n';

const PRIVACY = ['Pública', 'Privada'] as const;
const TABS = ['Ajustes', 'Promoción'] as const;

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <View className="gap-2 px-5">
      <Text className="text-xs text-slate-400">{label}</Text>
      <View className="flex-row flex-wrap gap-2.5">
        {ROOM_COLORS.map((color, i) => (
          <Pressy key={color} label={tr('{what}: color {n}', { what: label, n: i + 1 })} onPress={() => onChange(color)}>
            <View className="h-9 w-9 items-center justify-center rounded-full border-2"
              style={{ backgroundColor: color, borderColor: value === color ? '#fff' : '#ffffff26' }}>
              {value === color && <Check size={16} color="#fff" />}
            </View>
          </Pressy>
        ))}
      </View>
    </View>
  );
}

export function RoomForm({ room, price, onClose, onSaved }: {
  /** la sala que se configura; sin ella se crea una */
  room?: Room;
  price: number;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { session, profile, refreshProfile } = useAuth();
  const online = useOnline();
  const me = session!.user.id;
  // el mismo id en cada reintento: el servidor no cobra dos veces
  const [id] = useState(() => room?.id ?? newId());
  const [form, setForm] = useState<RoomInput>(() => ({
    title: room?.title ?? '',
    description: room?.description ?? '',
    genres: room?.genres ?? [],
    is_public: room?.is_public ?? true,
    color: room?.color ?? ROOM_COLORS[0],
    color_end: room?.color_end ?? '#0d1030',
    icon: room?.icon ?? 'users',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Ajustes');
  const set = (change: Partial<RoomInput>) => setForm((current) => ({ ...current, ...change }));

  const missing = room ? 0 : Math.max(0, price - (profile?.gp ?? 0));
  const short = form.title.trim().length < 3;

  function toggleGenre(key: string) {
    if (form.genres.includes(key)) set({ genres: form.genres.filter((g) => g !== key) });
    else if (form.genres.length < MAX_GENRES) set({ genres: [...form.genres, key] });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (room) {
        const result = await updateRoom(id, form);
        if (result === 'ok') return onSaved(id);
        setError(result === 'title_taken'
          ? tr('Ya existe una sala con ese nombre.')
          : tr('La sala está suspendida: renuévala para poder cambiarla.'));
      } else {
        const { result, gp } = await createRoom(id, form);
        // el saldo se ve al momento; la sincronización trae el resto
        writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp });
        refreshProfile();
        if (result === 'ok') return onSaved(id);
        setError(result === 'not_enough' ? tr('No tienes GP suficientes.')
          : result === 'title_taken' ? tr('Ya existe una sala con ese nombre.') : tr('No se pudo crear la sala.'));
      }
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  const note = !online
    ? tr('Necesitas conexión.')
    : missing
      ? tr('Te faltan {n} GP. Reclama tu racha cada día para conseguirlos.', { n: missing })
      : short
        ? tr('El nombre necesita al menos 3 letras.')
        : null;

  return (
    <Sheet visible onClose={onClose} title={room ? tr('Configurar sala') : tr('Crear sala')}>
      {/* una sala ya creada tiene además su promoción */}
      {room && <Segmented options={TABS} value={tab} onChange={setTab} />}
      {room && tab === 'Promoción' ? (
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
          <RoomPromotion room={room} />
        </ScrollView>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 8 }}>
          {/* así se verá */}
          <View className="items-center py-2">
            <RoomCard width={110} room={{
              ...form, id, owner_id: me, paid_until: '', delete_at: '', suspended: false, invited: false,
              is_member: true, members: 1, online: 0,
            }} />
          </View>

          <View className="gap-2 px-5 pt-2">
            <Field icon={PenLine} placeholder={tr('Nombre de la sala')} value={form.title} maxLength={40}
              autoCapitalize="sentences" onChangeText={(title) => set({ title })} />
            <TextInput
              className="rounded-2xl border border-white/10 bg-white/5 px-4"
              style={{ minHeight: 80, color: '#fff', fontSize: 16, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' }}
              placeholder={tr('Descripción (opcional)')} placeholderTextColor={colors.muted}
              value={form.description} onChangeText={(description) => set({ description })} multiline maxLength={300} />
          </View>

          <Section title={tr('¿A qué soléis jugar?')} note={`${form.genres.length}/${MAX_GENRES}`} />
          <View className="flex-row flex-wrap gap-2 px-5">
            {ROOM_GENRES.map((genre) => {
              const on = form.genres.includes(genre.key);
              return (
                <Pressy key={genre.key} label={genre.name} onPress={() => toggleGenre(genre.key)}>
                  <View className={`rounded-full border px-3 py-2 ${on ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/10 bg-white/5'}`}>
                    <Text className={`text-xs font-semibold ${on ? 'text-white' : 'text-slate-400'}`}>{genre.name}</Text>
                  </View>
                </Pressy>
              );
            })}
          </View>

          <Section title={tr('Privacidad')} />
          <Segmented options={PRIVACY} value={form.is_public ? 'Pública' : 'Privada'}
            onChange={(value) => set({ is_public: value === 'Pública' })} />
          <Text className="px-6 pt-2 text-xs leading-4 text-slate-400">
            {form.is_public
              ? tr('La encuentra cualquiera en Salas y puede unirse.')
              : tr('No aparece en Salas: solo entra quien invites.')}
          </Text>

          <Section title={tr('Fondo')} />
          <View className="gap-3">
            <Swatches label={tr('Color de arriba')} value={form.color} onChange={(color) => set({ color })} />
            <Swatches label={tr('Color de abajo')} value={form.color_end} onChange={(color_end) => set({ color_end })} />
          </View>

          <Section title={tr('Icono')} />
          <View className="flex-row flex-wrap gap-2.5 px-5">
            {Object.entries(ROOM_ICONS).map(([key, Icon], i) => (
              <Pressy key={key} label={tr('Icono {n}', { n: i + 1 })} onPress={() => set({ icon: key })}>
                <View className={`h-11 w-11 items-center justify-center rounded-2xl border ${form.icon === key ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/10 bg-white/5'}`}>
                  <Icon size={20} color="#fff" />
                </View>
              </Pressy>
            ))}
          </View>

          <View className="gap-2 px-5 pt-5">
            <ErrorNote message={error} />
            <Button title={room ? tr('Guardar cambios') : tr('Crear sala por {price} GP', { price })}
              icon={room ? Check : DoorOpen} loading={busy} disabled={!online || short || missing > 0} onPress={save} />
            {note && <Text className="text-center text-xs leading-4 text-slate-400">{note}</Text>}
            {!room && (
              <Text className="text-center text-xs leading-4 text-slate-500">
                {tr('Dura {days} días. Para mantenerla se pagan otros {price} GP; si no, queda suspendida una semana y después se elimina.', { days: ROOM_DAYS, price })}
              </Text>
            )}
          </View>
        </ScrollView>
      )}
    </Sheet>
  );
}
