// Opciones en pastillas, para elegir una: en una fila que se desliza hacia los lados o, con `wrap`, todas a la vista en varias
import type { LucideIcon } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { Text } from './Text';
import { Pressy } from './ui';

export function Chips<T extends string>({ options, value, onChange, wrap }: {
  options: { key: T; name: string; icon?: LucideIcon; color?: string }[];
  value: T;
  onChange: (key: T) => void;
  wrap?: boolean;
}) {
  const chips = options.map(({ key, name, icon: Icon, color }) => {
    const on = key === value;
    return (
      <Pressy key={key} label={name} onPress={() => onChange(key)}
        // Android: con fondo y borde siempre puestos, al cambiar no pierde las esquinas
        className={`h-10 flex-row items-center gap-2 overflow-hidden rounded-full border px-4 ${on ? 'border-indigo-400 bg-indigo-500' : 'border-white/10 bg-white/5'}`}>
        {Icon && <Icon size={16} color={on ? '#fff' : '#94a3b8'} />}
        {color && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />}
        <Text className={`text-sm font-bold ${on ? 'text-white' : 'text-slate-300'}`}>{name}</Text>
      </Pressy>
    );
  });
  if (wrap) return <View className="flex-row flex-wrap gap-2 px-5">{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {chips}
    </ScrollView>
  );
}
