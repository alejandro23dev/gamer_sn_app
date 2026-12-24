// Elegir el sonido de las notificaciones: fila que abre la lista; al tocar uno, suena
import { useVideoPlayer } from 'expo-video';
import { Check, ChevronRight, Volume2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { Pressy } from './ui';
import { registerPush } from '@/lib/notifications';
import { SOUNDS, readSound, saveSound } from '@/lib/sounds';
import { tr } from '@/lib/i18n';

export function SoundSetting() {
  const [selected, setSelected] = useState(readSound);
  const [open, setOpen] = useState(false);
  // expo-video también reproduce audio: no hace falta otra librería para la prueba
  const player = useVideoPlayer(null);
  const current = SOUNDS.find((s) => s.id === selected)!;

  async function choose({ id, file }: (typeof SOUNDS)[number]) {
    saveSound(id);
    setSelected(id);
    if (!file) return player.pause(); // el del sistema no se puede reproducir desde la app
    try {
      await player.replaceAsync(file);
      player.play();
    } catch (e) {
      console.log('Sonido:', e);
    }
  }

  function close() {
    setOpen(false);
    player.pause();
    // se avisa al servidor al terminar; sin conexión se enviará al volver a tenerla
    registerPush({ ask: false }).catch((e) => console.log('Push:', e.message));
  }

  return (
    <>
      <Pressy label={tr('Sonido de notificación: {name}', { name: current.name })} onPress={() => setOpen(true)}>
        <View className="mx-5 mb-4 flex-row items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <Volume2 size={19} color="#22d3ee" />
          <Text className="flex-1 text-base text-white">{tr('Sonido')}</Text>
          <Text className="text-sm font-bold text-cyan-300">{current.name}</Text>
          <ChevronRight size={18} color="#64748b" />
        </View>
      </Pressy>

      <Sheet visible={open} title={tr('Sonido de notificación')} onClose={close}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 4 }}>
          {SOUNDS.map((sound) => (
            <Pressy key={sound.id} label={sound.name} onPress={() => choose(sound)}>
              <View className={`flex-row items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 ${sound.id === selected ? 'bg-indigo-500/30' : 'bg-transparent'}`}>
                <View className="flex-1">
                  <Text className="text-base font-bold text-white">{sound.name}</Text>
                  <Text className="text-xs text-slate-400">{sound.detail}</Text>
                </View>
                {sound.id === selected && <Check size={18} color="#22d3ee" />}
              </View>
            </Pressy>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}
