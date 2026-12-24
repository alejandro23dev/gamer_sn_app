// Guías paso a paso para enlazar cada plataforma
import { Lightbulb } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { Pressy } from './ui';
import type { Provider } from '@/lib/types';
import { tr } from '@/lib/i18n';

type Method = { label: string; steps: { title: string; detail: string }[] };
type Guide = { title: string; intro: string; color: string; methods: Method[]; tip: string };

const GUIDES: Record<Provider, Guide> = {
  psn: {
    title: tr('Tu Online ID de PlayStation'),
    intro: tr('Es el nombre con el que te ven tus amigos en PSN. No es tu correo.'),
    color: '#2563eb',
    methods: [
      {
        label: tr('En PS5'),
        steps: [
          { title: tr('Abre "Ajustes"'), detail: tr('El icono de engranaje, arriba a la derecha de la pantalla de inicio.') },
          { title: tr('Entra en "Usuarios y cuentas"'), detail: tr('Después elige "Cuenta".') },
          { title: tr('Selecciona "Perfil"'), detail: tr('Verás el campo "ID online".') },
          { title: tr('Cópialo aquí'), detail: tr('Escríbelo tal cual, con sus guiones.') },
        ],
      },
      {
        label: tr('En el móvil'),
        steps: [
          { title: tr('Abre PlayStation App'), detail: tr('Inicia sesión con tu cuenta de PSN.') },
          { title: tr('Toca tu avatar'), detail: tr('Se abrirá tu perfil.') },
          { title: tr('Mira el nombre de usuario'), detail: tr('Ese es tu Online ID. Escríbelo aquí.') },
        ],
      },
    ],
    tip: tr('Tu contraseña de PlayStation nunca se pide en esta app.'),
  },
  xbox: {
    title: tr('Tu gamertag de Xbox'),
    intro: tr('Es tu nombre de jugador en la cuenta de Microsoft.'),
    color: '#16a34a',
    methods: [
      {
        label: tr('En la consola'),
        steps: [
          { title: tr('Pulsa el botón Xbox'), detail: tr('Se abre la guía.') },
          { title: tr('Ve a "Perfil y sistema"'), detail: tr('Selecciona tu perfil.') },
          { title: tr('Entra en "Mi perfil"'), detail: tr('Tu gamertag aparece junto a tu imagen.') },
          { title: tr('Cópialo aquí'), detail: tr('Respeta los números del final si los tiene.') },
        ],
      },
      {
        label: tr('En el móvil o PC'),
        steps: [
          { title: tr('Abre la app Xbox o xbox.com'), detail: tr('Inicia sesión con tu cuenta de Microsoft.') },
          { title: tr('Toca tu imagen de perfil'), detail: tr('Verás tu gamertag.') },
          { title: tr('Escríbelo aquí'), detail: tr('Escríbelo tal cual.') },
        ],
      },
    ],
    tip: tr('Tu contraseña de Microsoft nunca se pide en esta app.'),
  },
  steam: {
    title: tr('Tu código de amigo de Steam'),
    intro: tr('Con tu código de amigo (un número) o el enlace de tu perfil, tus amigos llegan directo a ti. El nombre solo no basta: muchos jugadores comparten el mismo.'),
    color: '#0ea5e9',
    methods: [
      {
        label: tr('En el PC'),
        steps: [
          { title: tr('Abre Steam'), detail: tr('Inicia sesión con tu cuenta.') },
          { title: tr('Entra en "Amigos"'), detail: tr('En el menú de arriba, elige "Añadir un amigo".') },
          { title: tr('Copia "Tu código de amigo"'), detail: tr('Es el número que aparece arriba.') },
          { title: tr('Pégalo aquí'), detail: tr('En el campo de Steam de tu perfil.') },
        ],
      },
      {
        label: tr('En el móvil'),
        steps: [
          { title: tr('Abre la app de Steam'), detail: tr('Inicia sesión con tu cuenta.') },
          { title: tr('Ve a tus amigos'), detail: tr('Y toca "Añadir amigos".') },
          { title: tr('Copia tu código de amigo'), detail: tr('Pégalo aquí. También sirve el enlace de tu perfil.') },
        ],
      },
    ],
    tip: tr('Tu contraseña de Steam nunca se pide en esta app.'),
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
            {tr('Los nombres de los menús pueden variar según la versión y el idioma.')}
          </Text>
        </ScrollView>
      )}
    </Sheet>
  );
}
