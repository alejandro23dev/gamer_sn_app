// Lo que se acepta cada vez que se publica. El botón no se puede tocar hasta que pasan unos segundos, para que dé tiempo a leerlo.
// Va dentro de la ventana de Publishing.tsx.
import { Gamepad2, ShieldAlert, UserCheck, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Text } from './Text';
import { Button } from './ui';
import { tr } from '@/lib/i18n';

/** Lo mínimo que se ve antes de poder aceptar */
const SECONDS = 10;

function Rule({ icon: Icon, color, text }: { icon: LucideIcon; color: string; text: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="h-10 w-10 items-center justify-center rounded-2xl" style={{ backgroundColor: `${color}22` }}>
        <Icon size={20} color={color} />
      </View>
      <Text className="flex-1 text-[15px] leading-[22px] text-slate-200">{text}</Text>
    </View>
  );
}

export function PublishRules({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(SECONDS);
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    // fuera de la app no cuenta: no se está leyendo
    const timer = setInterval(() => { if (AppState.currentState === 'active') setLeft((n) => n - 1); }, 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const accept = tr('Sí, estoy de acuerdo');
  return (
    <Animated.View entering={ZoomIn.duration(220)} style={{ width: '100%', maxWidth: 400 }}>
      <View className="gap-4 rounded-[28px] border border-white/10 bg-panel p-6">
        <Text className="text-center text-xl font-black text-white">{tr('Antes de publicar')}</Text>
        <Rule icon={UserCheck} color="#22d3ee" text={tr('Eres el responsable de tu contenido.')} />
        <Rule icon={Gamepad2} color="#a5b4fc"
          text={tr('Aquí solo se permite contenido relacionado con videojuegos, sin ofensas ni agresiones a otros jugadores.')} />
        <Rule icon={ShieldAlert} color="#f87171"
          text={tr('Se tomarán medidas severas con quien publique contenido explícito o de abuso.')} />
        <View className="mt-1 gap-2.5">
          <Button title={waiting ? `${accept} (${left})` : accept} disabled={waiting} onPress={onAccept} />
          <Button title={tr('Cancelar')} variant="ghost" onPress={onCancel} />
        </View>
      </View>
    </Animated.View>
  );
}
