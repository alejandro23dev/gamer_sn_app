// Auriculares con micrófono puestos alrededor del avatar: la señal de «en línea» de todos los jugadores,
// del color del fondo de su avatar. Desconectado no se llevan.
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { tr } from '@/lib/i18n';

/** Lo que se separa el aro de luz del avatar (ver AvatarRing) */
const RING = 2;

/** Mezcla un color #rgb o #rrggbb con negro (amount < 0) o con blanco (amount > 0). null si no es un hex */
function shade(hex: string, amount: number): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const full = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const mixed = [0, 2, 4].map((i) => {
    const channel = parseInt(full.slice(i, i + 2), 16);
    const target = amount < 0 ? 0 : 255;
    return Math.round(channel + (target - channel) * Math.abs(amount)).toString(16).padStart(2, '0');
  });
  return `#${mixed.join('')}`;
}

/** El color del fondo del avatar, con su tono oscuro y su tono claro */
function palette(color: string) {
  const dark = shade(color, -0.45);
  const light = shade(color, 0.7);
  // un color que no sea hexadecimal no se puede oscurecer ni aclarar: se pinta tal cual
  return dark && light ? { body: color, dark, light } : { body: color, dark: color, light: color };
}

/** Margen que ocupa el dibujo alrededor del avatar (las orejeras salen a los lados) */
const margin = (size: number) => Math.ceil(size * 0.17) + RING + 2;

/** Lo que sobresale por encima del avatar: el espacio que hay que dejarle arriba para que no se recorte */
export const headsetReach = (size: number) => Math.ceil(size * 0.09) + RING + 3;

export const Headset = memo(function Headset({ size, color }: { size: number; color: string }) {
  const c = palette(color);
  const pad = margin(size);
  const mid = size / 2;
  // la diadema pasa justo por fuera del aro; las orejeras van a los lados, a la altura de las orejas
  const radius = mid + RING + size * 0.045;
  const band = Math.max(2.4, size * 0.075);
  const cupW = size * 0.16;
  const cupH = size * 0.36;
  const cupTop = mid - cupH * 0.45;
  const mic = Math.max(1.6, size * 0.03);

  return (
    <View accessibilityLabel={tr('En línea')}
      style={{ position: 'absolute', left: -pad, top: -pad, width: size + pad * 2, height: size + pad * 2, pointerEvents: 'none' }}>
      <Svg width={size + pad * 2} height={size + pad * 2} viewBox={`${-pad} ${-pad} ${size + pad * 2} ${size + pad * 2}`}>
        {/* micrófono: sale de la orejera derecha y baja hasta el borde del avatar */}
        <Path d={`M ${mid + radius} ${cupTop + cupH * 0.9} Q ${mid + radius * 0.98} ${mid + size * 0.55} ${mid + size * 0.27} ${mid + size * 0.52}`}
          fill="none" stroke={c.dark} strokeWidth={mic + 1.6} strokeLinecap="round" />
        <Path d={`M ${mid + radius} ${cupTop + cupH * 0.9} Q ${mid + radius * 0.98} ${mid + size * 0.55} ${mid + size * 0.27} ${mid + size * 0.52}`}
          fill="none" stroke={c.body} strokeWidth={mic} strokeLinecap="round" />
        <Circle cx={mid + size * 0.27} cy={mid + size * 0.52} r={Math.max(2, size * 0.05)} fill={c.light} stroke={c.dark} strokeWidth={1.4} />

        {/* diadema: de una orejera a la otra por arriba */}
        <Path d={`M ${mid - radius} ${mid} A ${radius} ${radius} 0 0 1 ${mid + radius} ${mid}`}
          fill="none" stroke={c.dark} strokeWidth={band + 2.4} strokeLinecap="round" />
        <Path d={`M ${mid - radius} ${mid} A ${radius} ${radius} 0 0 1 ${mid + radius} ${mid}`}
          fill="none" stroke={c.body} strokeWidth={band} strokeLinecap="round" />
        <Path d={`M ${mid - radius * 0.9} ${mid - radius * 0.42} A ${radius} ${radius} 0 0 1 ${mid - radius * 0.3} ${mid - radius * 0.95}`}
          fill="none" stroke={c.light} strokeWidth={Math.max(1, band * 0.25)} strokeLinecap="round" opacity={0.7} />

        {/* orejeras con su almohadilla hacia el avatar */}
        {([-1, 1] as const).map((side) => {
          const x = mid + side * radius - cupW / 2;
          const pad2 = cupW * 0.3;
          return (
            <G key={side}>
              <Rect x={x} y={cupTop} width={cupW} height={cupH} rx={cupW * 0.42} fill={c.body} stroke={c.dark} strokeWidth={1.6} />
              <Rect x={side === -1 ? x + cupW - pad2 : x} y={cupTop + cupH * 0.1} width={pad2} height={cupH * 0.8}
                rx={pad2 / 2} fill={c.dark} />
              <Rect x={x + cupW * 0.2} y={cupTop + cupH * 0.14} width={Math.max(1, cupW * 0.14)} height={cupH * 0.3}
                rx={1} fill={c.light} opacity={0.7} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
});
