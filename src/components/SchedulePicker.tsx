// Elegir el día y la hora de un evento: un calendario de un mes y la hora en fichas. Todo dibujado aquí, sin
// selectores nativos: se ve igual en iPhone, Android y la web, y no necesita una compilación nueva de la app.
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { Text } from './Text';
import { Pressy } from './ui';
import { MAX_DAYS_AHEAD, eventTime } from '@/lib/events';
import { lang, locale, tr } from '@/lib/i18n';

const MINUTES = [0, 15, 30, 45];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

/** El mismo día y hora, en otro día */
const withDay = (value: Date, day: Date) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), value.getHours(), value.getMinutes());

/** El día con la hora o los minutos cambiados */
const withTime = (value: Date, hours: number, minutes: number) =>
  new Date(value.getFullYear(), value.getMonth(), value.getDate(), hours, minutes);

function Chip({ label, on, color, onPress }: { label: string; on: boolean; color: string; onPress: () => void }) {
  return (
    <Pressy label={label} onPress={onPress}>
      <View className={`rounded-full border px-3.5 py-2 ${on ? '' : 'border-white/10 bg-white/5'}`}
        style={on ? { backgroundColor: color, borderColor: '#ffffff80' } : undefined}>
        <Text className={`text-sm font-bold ${on ? 'text-white' : 'text-slate-300'}`}>{label}</Text>
      </View>
    </Pressy>
  );
}

export function SchedulePicker({ value, month, color, onChange, onMonth }: {
  value: Date;
  /** el primer día del mes que se está viendo */
  month: Date;
  color: string;
  onChange: (next: Date) => void;
  onMonth: (next: Date) => void;
}) {
  const today = startOfDay(new Date());
  const last = new Date(today.getFullYear(), today.getMonth(), today.getDate() + MAX_DAYS_AHEAD);
  // en español la semana empieza el lunes; en inglés, el domingo
  const firstWeekday = lang === 'es' ? 1 : 0;
  const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() - firstWeekday + 7) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array<null>(offset).fill(null), ...Array.from({ length: days }, (_, i) =>
    new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 7 + firstWeekday + i).toLocaleDateString(locale, { weekday: 'narrow' }));
  const canBack = month > new Date(today.getFullYear(), today.getMonth(), 1);
  const canForward = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= last;
  const title = month.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  return (
    <View className="gap-3">
      <View className="mx-5 rounded-3xl border border-white/10 bg-white/5 p-3">
        <View className="flex-row items-center pb-2">
          <Pressy label={tr('Mes anterior')} disabled={!canBack} onPress={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            className={`h-9 w-9 items-center justify-center rounded-full bg-white/10 ${canBack ? '' : 'opacity-30'}`}>
            <ChevronLeft size={18} color="#fff" />
          </Pressy>
          <Text className="flex-1 text-center text-base font-bold capitalize text-white">{title}</Text>
          <Pressy label={tr('Mes siguiente')} disabled={!canForward} onPress={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            className={`h-9 w-9 items-center justify-center rounded-full bg-white/10 ${canForward ? '' : 'opacity-30'}`}>
            <ChevronRight size={18} color="#fff" />
          </Pressy>
        </View>
        <View className="flex-row">
          {weekdays.map((day, i) => (
            <Text key={i} className="flex-1 pb-1 text-center text-xs font-bold uppercase text-slate-500">{day}</Text>
          ))}
        </View>
        <View className="flex-row flex-wrap">
          {cells.map((day, i) => {
            if (!day) return <View key={`empty-${i}`} style={{ width: `${100 / 7}%`, height: 40 }} />;
            const disabled = day < today || day > last;
            const on = sameDay(day, value);
            const isToday = sameDay(day, today);
            return (
              <View key={day.getDate()} style={{ width: `${100 / 7}%`, height: 40 }} className="items-center justify-center">
                <Pressy label={day.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                  disabled={disabled} onPress={() => onChange(withDay(value, day))}>
                  <View className={`h-9 w-9 items-center justify-center rounded-full ${isToday && !on ? 'border border-white/30' : ''}`}
                    style={on ? { backgroundColor: color } : undefined}>
                    <Text className={`text-sm font-bold ${on ? 'text-white' : disabled ? 'text-slate-700' : 'text-slate-200'}`}>
                      {day.getDate()}
                    </Text>
                  </View>
                </Pressy>
              </View>
            );
          })}
        </View>
      </View>

      <Text className="px-5 text-xs text-slate-400">{tr('Hora')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        {HOURS.map((h) => (
          <Chip key={h} label={eventTime(new Date(2024, 0, 1, h, 0))} color={color} on={value.getHours() === h}
            onPress={() => onChange(withTime(value, h, value.getMinutes()))} />
        ))}
      </ScrollView>
      <Text className="px-5 text-xs text-slate-400">{tr('Minutos')}</Text>
      <View className="flex-row gap-2 px-5">
        {MINUTES.map((m) => (
          <Chip key={m} label={`:${String(m).padStart(2, '0')}`} color={color} on={value.getMinutes() === m}
            onPress={() => onChange(withTime(value, value.getHours(), m))} />
        ))}
      </View>
    </View>
  );
}
