// Guías paso a paso para enlazar cada plataforma
import { Lightbulb } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Sheet } from './Sheet';
import { Pressy } from './ui';
import type { Provider } from '@/lib/types';

type Method = { label: string; steps: { title: string; detail: string }[] };
type Guide = { title: string; intro: string; color: string; methods: Method[]; tip: string };

const GUIDES: Record<Provider, Guide> = {
  psn: {
    title: 'Tu Online ID de PlayStation',
    intro: 'Es el nombre con el que te ven tus amigos en PSN. No es tu correo.',
    color: '#2563eb',
    methods: [
      {
        label: 'En PS5',
        steps: [
          { title: 'Abre "Ajustes"', detail: 'El icono de engranaje, arriba a la derecha de la pantalla de inicio.' },
          { title: 'Entra en "Usuarios y cuentas"', detail: 'Después elige "Cuenta".' },
          { title: 'Selecciona "Perfil"', detail: 'Verás el campo "ID online".' },
          { title: 'Cópialo aquí', detail: 'Escríbelo tal cual, con sus guiones.' },
        ],
      },
      {
        label: 'En el móvil',
        steps: [
          { title: 'Abre PlayStation App', detail: 'Inicia sesión con tu cuenta de PSN.' },
          { title: 'Toca tu avatar', detail: 'Se abrirá tu perfil.' },
          { title: 'Mira el nombre de usuario', detail: 'Ese es tu Online ID. Escríbelo aquí.' },
        ],
      },
    ],
    tip: 'Tu contraseña de PlayStation nunca se pide en esta app.',
  },
  xbox: {
    title: 'Tu gamertag de Xbox',
    intro: 'Es tu nombre de jugador en la cuenta de Microsoft.',
    color: '#16a34a',
    methods: [
      {
        label: 'En la consola',
        steps: [
          { title: 'Pulsa el botón Xbox', detail: 'Se abre la guía.' },
          { title: 'Ve a "Perfil y sistema"', detail: 'Selecciona tu perfil.' },
          { title: 'Entra en "Mi perfil"', detail: 'Tu gamertag aparece junto a tu imagen.' },
          { title: 'Cópialo aquí', detail: 'Respeta los números del final si los tiene.' },
        ],
      },
      {
        label: 'En el móvil o PC',
        steps: [
          { title: 'Abre la app Xbox o xbox.com', detail: 'Inicia sesión con tu cuenta de Microsoft.' },
          { title: 'Toca tu imagen de perfil', detail: 'Verás tu gamertag.' },
          { title: 'Escríbelo aquí', detail: 'Escríbelo tal cual.' },
        ],
      },
    ],
    tip: 'Tu contraseña de Microsoft nunca se pide en esta app.',
  },
  steam: {
    title: 'Tu código de amigo de Steam',
    intro: 'Con tu código de amigo (un número) o el enlace de tu perfil, tus amigos llegan directo a ti. El nombre solo no basta: muchos jugadores comparten el mismo.',
    color: '#0ea5e9',
    methods: [
      {
        label: 'En el PC',
        steps: [
          { title: 'Abre Steam', detail: 'Inicia sesión con tu cuenta.' },
          { title: 'Entra en "Amigos"', detail: 'En el menú de arriba, elige "Añadir un amigo".' },
          { title: 'Copia "Tu código de amigo"', detail: 'Es el número que aparece arriba.' },
          { title: 'Pégalo aquí', detail: 'En el campo de Steam de tu perfil.' },
        ],
      },
      {
        label: 'En el móvil',
        steps: [
          { title: 'Abre la app de Steam', detail: 'Inicia sesión con tu cuenta.' },
          { title: 'Ve a tus amigos', detail: 'Y toca "Añadir amigos".' },
          { title: 'Copia tu código de amigo', detail: 'Pégalo aquí. También sirve el enlace de tu perfil.' },
        ],
      },
    ],
    tip: 'Tu contraseña de Steam nunca se pide en esta app.',
  },
};

export function PlatformHelp({ provider, onClose }: { provider: Provider | null; onClose: () => void }) {
  const [method, setMethod] = useState(0);
  const guide = provider ? GUIDES[provider] : null;
  const selected = guide?.methods[Math.min(method, guide.methods.length - 1)];

  return (
    <Sheet visible={!!guide} title={guide?.title ?? ''} onClose={() => { setMethod(0); onClose(); }}>
      {guide && selected && (
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          <Text className="mb-4 text-base leading-6 text-slate-300">{guide.intro}</Text>

          {guide.methods.length > 1 && (
            <View className="mb-4 flex-row rounded-full bg-white/5 p-1">
              {guide.methods.map((m, i) => (
                <Pressy key={m.label} style={{ flex: 1 }} label={m.label} onPress={() => setMethod(i)}>
                  <View className="items-center overflow-hidden rounded-full py-2.5"
                    style={{ backgroundColor: m === selected ? guide.color : 'transparent' }}>
                    <Text className="text-sm font-bold text-white">{m.label}</Text>
                  </View>
                </Pressy>
              ))}
            </View>
          )}

          {selected.steps.map((step, i) => (
            <Animated.View key={`${selected.label}-${i}`} entering={FadeInDown.delay(i * 70).duration(260)}>
              <View className="flex-row gap-4">
                <View className="items-center">
                  <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: guide.color }}>
                    <Text className="text-base font-black text-white">{i + 1}</Text>
                  </View>
                  {/* línea que une los pasos */}
                  {i < selected.steps.length - 1 && <View className="w-0.5 flex-1 bg-white/15" />}
                </View>
                <View className="flex-1 pb-5">
                  <Text className="text-base font-bold text-white">{step.title}</Text>
                  <Text className="mt-0.5 text-sm leading-5 text-slate-400">{step.detail}</Text>
                </View>
              </View>
            </Animated.View>
          ))}

          <View className="flex-row items-center gap-3 rounded-2xl bg-amber-400/10 p-4">
            <Lightbulb size={20} color="#fbbf24" />
            <Text className="flex-1 text-sm leading-5 text-amber-100">{guide.tip}</Text>
          </View>
          <Text className="mt-3 text-center text-xs text-slate-500">
            Los nombres de los menús pueden variar según la versión y el idioma.
          </Text>
        </ScrollView>
      )}
    </Sheet>
  );
}
