// Tirar hacia abajo para recargar, con la cinta del borde de la pantalla en vez de la rueda del teléfono (RefreshControl no deja cambiarla).
// Se enciende conforme se tira; al soltar pasado el tope se queda dando vueltas hasta que acaba `onRefresh`.
import { useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useNativeGesture, usePanGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { EdgeLoader } from './EdgeLoader';
import { tap } from '@/lib/haptics';

/** Lo que hay que tirar para que recargue al soltar, y lo más que se puede */
const ENOUGH = 78;
const MAX = 120;
/** Lo mínimo que se ve: que no sea un parpadeo */
const MIN_SHOWN = 700;

export function PullToRefresh({ scrollY, onRefresh, over, children }: {
  /** por dónde va la lista: solo se tira cuando está arriba del todo */
  scrollY: SharedValue<number>;
  onRefresh: () => Promise<unknown>;
  /** lo que va por encima de la lista */
  over?: ReactNode;
  /** la lista (ScrollView o FlatList) */
  children: ReactElement;
}) {
  const [shown, setShown] = useState(false);
  const pull = useSharedValue(0);
  /** desde dónde se cuenta: la lista puede llegar arriba con el dedo ya en marcha. -1: aún no se tira */
  const start = useSharedValue(-1);
  const busy = useSharedValue(false);

  async function run() {
    await Promise.all([onRefresh().catch(() => {}), new Promise((resolve) => setTimeout(resolve, MIN_SHOWN))]);
    busy.set(false);
    pull.set(withTiming(0, { duration: 220 }));
    setTimeout(() => {
      if (!busy.get() && start.get() < 0) setShown(false);
    }, 260);
  }

  const list = useNativeGesture();
  const drag = usePanGesture({
    activeOffsetY: 12,
    failOffsetY: -12,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      if (busy.get()) return;
      if (scrollY.get() > 0) {
        if (start.get() >= 0) {
          pull.set(withTiming(0, { duration: 150 }, (finished) => {
            if (finished) scheduleOnRN(setShown, false);
          }));
        }
        start.set(-1);
        return;
      }
      if (start.get() < 0) {
        start.set(Math.max(0, e.translationY));
        scheduleOnRN(setShown, true);
      }
      // cada vez cuesta más
      const next = MAX * (1 - Math.exp(-Math.max(0, e.translationY - start.get()) / 130));
      if (next >= ENOUGH && pull.get() < ENOUGH) scheduleOnRN(tap);
      pull.set(next);
    },
    onDeactivate: (e) => {
      'worklet';
      if (start.get() < 0) return;
      start.set(-1);
      if (!e.canceled && pull.get() >= ENOUGH) {
        busy.set(true);
        pull.set(ENOUGH);
        scheduleOnRN(run);
        return;
      }
      pull.set(withTiming(0, { duration: 180 }, (finished) => {
        if (finished) scheduleOnRN(setShown, false);
      }));
    },
  });
  const gesture = useSimultaneousGestures(drag, list);

  // entera, ya recarga al soltar
  const strength = useDerivedValue(() => Math.min(1, pull.get() / ENOUGH));

  return (
    <View style={styles.box}>
      <GestureDetector gesture={gesture}>{children}</GestureDetector>
      {over}
      {shown && <EdgeLoader strength={strength} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden' },
});
