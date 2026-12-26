// La forma de todas las pantallas de Ajustes: cabecera con el botón de volver y el contenido desplazable, sin que lo tape el teclado
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RowsSkeleton } from './Skeleton';
import { Background, Header } from './ui';
import { useAuth } from '@/context/Auth';
import type { Player } from '@/lib/types';

export function SettingsScreen({ title, children }: { title: string; children: (profile: Player) => ReactNode }) {
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  return (
    <Background tint={`${profile?.avatar_color ?? '#1b1f4b'}66`}>
      <Header title={title} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          {profile ? children(profile) : <RowsSkeleton count={4} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </Background>
  );
}
