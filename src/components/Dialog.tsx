// Alertas propias de la app, en lugar de las del sistema
import { Info, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Text } from './Text';
import { Button } from './ui';
import { tr } from '@/lib/i18n';
import { useAdShowing, useWindow } from '@/lib/windows';

type DialogOptions = {
  title: string;
  message: string;
  confirmText?: string;
  /** si se indica, el diálogo pide confirmación */
  cancelText?: string;
  danger?: boolean;
  icon?: LucideIcon;
};

type Request = DialogOptions & { resolve: (accepted: boolean) => void };

let present: ((request: Request) => void) | null = null;

/** Muestra el diálogo. Devuelve true si el usuario acepta. */
export function showDialog(options: DialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (present) present({ ...options, resolve });
    else resolve(false);
  });
}

/** Se monta una sola vez en la raíz */
export function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  const current = queue[0];
  // con un anuncio delante, espera a que se vaya
  const visible = !useAdShowing() && !!current;
  useWindow(visible);

  useEffect(() => {
    present = (request) => setQueue((q) => [...q, request]);
    return () => {
      present = null;
    };
  }, []);

  function close(accepted: boolean) {
    current?.resolve(accepted);
    setQueue((q) => q.slice(1));
  }

  const Icon = current?.icon ?? Info;
  const tint = current?.danger ? '#f87171' : '#22d3ee';

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(false)}>
      <View className="flex-1 items-center justify-center bg-black/75 px-8">
        {current && (
          <Animated.View entering={ZoomIn.duration(220)} style={{ width: '100%', maxWidth: 380 }}>
            <View className="items-center gap-3 rounded-[28px] border border-white/10 bg-panel p-6">
              <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: `${tint}22` }}>
                <Icon size={30} color={tint} />
              </View>
              <Text className="text-center text-xl font-black text-white">{current.title}</Text>
              <Text className="text-center text-base leading-6 text-slate-300">{current.message}</Text>
              <View className="mt-2 gap-2.5 self-stretch">
                <Button title={current.confirmText ?? tr('Aceptar')} variant={current.danger ? 'danger' : 'primary'}
                  onPress={() => close(true)} />
                {current.cancelText && <Button title={current.cancelText} variant="ghost" onPress={() => close(false)} />}
              </View>
            </View>
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}
