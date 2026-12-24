// Los textos de la app, con su letra (lib/font.ts). React Native no tiene una letra por defecto que cambiar:
// en toda la app se importan de aquí Text y TextInput, nunca de 'react-native'.
import type { ComponentProps } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';

import { FONT } from '@/lib/font';

export function Text({ style, ...props }: ComponentProps<typeof NativeText>) {
  return <NativeText {...props} style={[styles.font, style]} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof NativeTextInput>) {
  return <NativeTextInput {...props} style={[styles.font, style]} />;
}

const styles = StyleSheet.create({ font: { fontFamily: FONT } });
