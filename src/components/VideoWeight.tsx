// Lo que pesa el video que se va a publicar, debajo de él: en blanco si es ligero, en amarillo si pesa un poco y en rojo si pesa mucho.
// El botón abre los tamaños a los que se puede comprimir, con lo que pesaría en cada uno.
import { Check, HardDrive, Minimize2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { Pressy } from './ui';
import { locale, tr } from '@/lib/i18n';
import { canTrimVideos, type PickedMedia } from '@/lib/video';
import { MB, plan, qualitiesOf, videoSize, weightOf, type Side } from '@/lib/videoSize';

const COLORS = { light: '#ffffff', medium: '#facc15', heavy: '#f87171' };

const inMB = (size: number) => `${(size / MB).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

const NAMES: Record<Side, string> = {
  1080: tr('Máxima calidad'), 720: tr('Buena calidad'), 540: tr('Calidad media'), 360: tr('Lo más ligero'),
};

export function VideoWeight({ media, disabled, onCompress }: { media: PickedMedia; disabled: boolean; onCompress: (side: Side) => void }) {
  const [open, setOpen] = useState(false);
  const size = videoSize(media);
  const weight = size === undefined ? 'light' : weightOf(size);
  const color = COLORS[weight];
  const { compressed } = media;
  const note = weight === 'light'
    ? compressed ? tr('Comprimido a {n}p: listo para publicar', { n: compressed.side }) : tr('Ligero: listo para publicar')
    : !canTrimVideos ? tr('Pesa demasiado para publicarlo: elige uno más corto.')
      : weight === 'medium' ? tr('Un poco pesado: comprímelo para poder publicarlo')
        : tr('Muy pesado: comprímelo para poder publicarlo');
  return (
    <>
      <View className="mx-4 mt-2 flex-row items-center gap-3 rounded-2xl border bg-white/5 px-3.5 py-2.5"
        style={{ borderColor: weight === 'light' ? '#ffffff1a' : `${color}80` }}>
        <HardDrive size={20} color={color} />
        <View className="flex-1" accessible accessibilityLiveRegion="polite">
          {size !== undefined && (
            <Text className="text-base font-black" style={{ color }}>
              {/* recortado, aún no se sabe exacto */}
              {!compressed && media.trim ? '≈ ' : ''}{inMB(size)}
            </Text>
          )}
          <Text className="text-xs text-slate-300">{note}</Text>
        </View>
        {canTrimVideos && (
          <Pressy label={tr('Comprimir el video')} disabled={disabled} onPress={() => setOpen(true)}
            className={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 ${weight === 'light' ? 'bg-white/10' : 'bg-indigo-500'} ${disabled ? 'opacity-50' : ''}`}>
            <Minimize2 size={15} color="#fff" />
            <Text className="text-sm font-bold text-white">{compressed ? tr('Cambiar') : tr('Comprimir')}</Text>
          </Pressy>
        )}
      </View>
      <Sheet visible={open} title={tr('Comprimir el video')} onClose={() => setOpen(false)}>
        <Text className="px-5 pb-3 text-sm text-slate-400">{tr('Cuanto más pequeño, menos pesa y antes carga, pero se ve con menos detalle.')}</Text>
        <View className="gap-2 px-5 pb-2">
          {qualitiesOf(media).map(({ side }) => {
            const chosen = compressed?.side === side;
            const expected = plan(media, side).size; // 0: no se sabe lo que dura
            const weighs = chosen ? inMB(compressed.size) : expected ? `≈ ${inMB(expected)}` : '';
            return (
              <Pressy key={side} label={`${NAMES[side]}, ${side}p, ${weighs}`} onPress={() => { setOpen(false); if (!chosen) onCompress(side); }}>
                <View className={`flex-row items-center gap-3 rounded-2xl px-4 py-3.5 ${chosen ? 'bg-indigo-500/30' : 'bg-white/5'}`}>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-white">{NAMES[side]}</Text>
                    <Text className="text-xs text-slate-400">{side}p</Text>
                  </View>
                  <Text className="text-base font-black text-white">{weighs}</Text>
                  {chosen && <Check size={18} color="#22d3ee" />}
                </View>
              </Pressy>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}
