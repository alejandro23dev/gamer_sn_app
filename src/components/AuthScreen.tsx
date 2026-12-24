import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { Logo } from './Logo';
import { Text } from './Text';
import { Background } from './ui';

export function AuthScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Background>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
          <Animated.View entering={ZoomIn.duration(500)} style={{ alignItems: 'center' }}>
            <Logo size={112} />
          </Animated.View>
          <Text className="mb-6 mt-3 text-center text-3xl font-black text-white">{title}</Text>
          <Animated.View entering={FadeInDown.delay(150).duration(450)} style={{ gap: 14 }}>
            {children}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Background>
  );
}

