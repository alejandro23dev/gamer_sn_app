import { Stack } from 'expo-router';

import { useAuth } from '@/context/Auth';

export const unstable_settings = { initialRouteName: 'login' };

export default function AuthLayout() {
  const { step } = useAuth();
  // Con un código pendiente (correo sin verificar o segundo paso) solo se ve la pantalla del código,
  // también al reabrir la app. Sin él, esa pantalla no existe.
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom', contentStyle: { backgroundColor: '#05060f' } }}>
      <Stack.Protected guard={!step}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot" />
      </Stack.Protected>
      <Stack.Protected guard={!!step}>
        <Stack.Screen name="verify" />
      </Stack.Protected>
    </Stack>
  );
}
