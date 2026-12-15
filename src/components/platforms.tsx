// Plataforma principal de cada jugador: un icono genérico (no los logos de las marcas) junto a su nombre.
// Los nombres PlayStation, Xbox y Switch son de sus dueños y aquí solo identifican la plataforma.
import { Gamepad, Gamepad2, Monitor, Smartphone, Tablet } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { Pressy } from './ui';
import { tr } from '@/lib/i18n';

export const PLATFORMS = [
  { key: 'pc', name: 'PC', color: '#0891b2', icon: Monitor },
  { key: 'playstation', name: 'PlayStation', color: '#0070d1', icon: Gamepad2 },
  { key: 'xbox', name: 'Xbox', color: '#107c10', icon: Gamepad },
  { key: 'switch', name: 'Switch', color: '#e60012', icon: Tablet },
  { key: 'mobile', name: tr('Móvil'), color: '#7c3aed', icon: Smartphone },
] as const;

export const platformOf = (key?: string) => PLATFORMS.find((p) => p.key === key);

/** Icono cuadrado de la plataforma. No pinta nada si no se ha elegido */
export function PlatformBadge({ platform, size = 18, label }: { platform?: string; size?: number; label?: string }) {
  const info = platformOf(platform);
  if (!info) return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label ?? tr('Juega en {name}', { name: info.name })}
      style={{
        width: size, height: size, borderRadius: size * 0.3, backgroundColor: info.color,
        alignItems: 'center', justifyContent: 'center',
      }}>
      <info.icon size={size * 0.62} color="#fff" strokeWidth={2.2} />
    </View>
  );
}

/** Iconos de las plataformas en las que está un juego. El catálogo las guarda por su nombre */
export function GamePlatforms({ names }: { names: string[] }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {names.map((name) => {
        const info = PLATFORMS.find((p) => p.name === name);
        return info ? <PlatformBadge key={name} platform={info.key} size={32} label={tr('Disponible en {name}', { name })} /> : null;
      })}
    </View>
  );
}

/** Selector con los iconos. `mine` señala la plataforma del propio jugador */
export function PlatformPicker({ value, onChange, mine }: {
  value: string;
  onChange: (key: string) => void;
  mine?: string;
}) {
  return (
    <View className="flex-row gap-1.5">
      {PLATFORMS.map((p) => (
        <Pressy key={p.key} style={{ flex: 1 }} label={tr('Plataforma {name}', { name: p.name })} onPress={() => onChange(p.key)}>
          <View className={`items-center gap-1.5 rounded-2xl border py-2.5 ${
            value === p.key ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/10 bg-white/5'}`}>
            <PlatformBadge platform={p.key} size={32} />
            <Text className={`text-[10px] font-semibold ${value === p.key ? 'text-white' : 'text-slate-400'}`}
              numberOfLines={1}>
              {mine === p.key ? tr('Tuya') : p.name}
            </Text>
          </View>
        </Pressy>
      ))}
    </View>
  );
}
