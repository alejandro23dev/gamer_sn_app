import { LinearGradient } from 'expo-linear-gradient';
import { Link, router, type Href } from 'expo-router';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { longPress, tap } from '@/lib/haptics';
import { colors } from '@/lib/theme';
import { tr, type TextKey } from '@/lib/i18n';

type PressyProps = {
  onPress?: () => void;
  /** vibra y no cuenta además como toque */
  onLongPress?: () => void;
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  label?: string;
};

/** Botón con rebote y vibración, base de todo lo tocable */
export function Pressy({ onPress, onLongPress, children, className, style, disabled, label }: PressyProps) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      style={style}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => (scale.set(withSpring(0.95, { damping: 15, stiffness: 300 })))}
      onPressOut={() => (scale.set(withSpring(1, { damping: 12, stiffness: 220 })))}
      onPress={() => {
        tap();
        onPress?.();
      }}
      onLongPress={onLongPress && (() => {
        longPress();
        onLongPress();
      })}>
      <Animated.View style={animated}>
        <View className={className}>{children}</View>
      </Animated.View>
    </Pressable>
  );
}

export function Background({ children, tint = '#1b1f4b' }: { children: ReactNode; tint?: string }) {
  return (
    <View className="flex-1 bg-night">
      <LinearGradient
        colors={[tint, colors.night, colors.night]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

export function Header({ title, badge, subtitle, back, right }: {
  title: string;
  /** se muestra pegado al título */
  badge?: ReactNode;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-row items-center gap-3 px-5 pb-3" style={{ paddingTop: insets.top + 10 }}>
      {back && (
        <Pressy label={tr('Volver')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
          <ChevronLeft color="#fff" size={22} />
        </Pressy>
      )}
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="shrink text-2xl font-black text-white" numberOfLines={1}>{title}</Text>
          {badge}
        </View>
        {subtitle ? <Text className="text-xs text-slate-400">{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Button({ title, onPress, icon: Icon, variant = 'primary', loading, disabled }: {
  title: string;
  onPress: () => void;
  icon?: LucideIcon;
  variant?: 'primary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
}) {
  const content = (
    <View className="h-12 flex-row items-center justify-center gap-2 px-5">
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          {Icon && <Icon color={variant === 'danger' ? '#fca5a5' : '#fff'} size={18} />}
          <Text className={`text-base font-bold ${variant === 'danger' ? 'text-red-300' : 'text-white'}`}>
            {title}
          </Text>
        </>
      )}
    </View>
  );
  return (
    <Pressy onPress={onPress} disabled={loading || disabled} label={title}
      className={`overflow-hidden rounded-full ${disabled ? 'opacity-50' : ''}`}>
      {variant === 'primary' ? (
        <LinearGradient colors={[colors.cyan, colors.accent, colors.violet]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          {content}
        </LinearGradient>
      ) : (
        <View className={variant === 'danger' ? 'bg-red-500/15' : 'bg-white/10'}>{content}</View>
      )}
    </Pressy>
  );
}

/**
 * Línea de texto que lleva a otra pantalla, siempre centrada.
 * Va con `style`: en el móvil, Link ignora `className`.
 */
export function TextLink({ href, children }: { href: Href; children: ReactNode }) {
  return (
    <Link href={href} onPress={tap}
      style={{ alignSelf: 'center', textAlign: 'center', paddingVertical: 8, paddingHorizontal: 4 }}>
      {children}
    </Link>
  );
}

/** Texto grande, centrado en vertical y alineado a la izquierda */
const inputStyle = {
  flex: 1,
  alignSelf: 'stretch' as const,
  color: '#fff',
  fontSize: 18,
  paddingVertical: 0,
  paddingHorizontal: 0,
  includeFontPadding: false,
  textAlign: 'left' as const,
  textAlignVertical: 'center' as const,
};

export function Field({ icon: Icon, error, right, ...props }: TextInputProps & {
  icon: LucideIcon;
  error?: string;
  /** dentro del campo, a la derecha */
  right?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <View
        className={`h-14 flex-row items-center gap-3 rounded-2xl border bg-white/5 px-4 ${
          error ? 'border-red-400' : focused ? 'border-cyan-400' : 'border-white/10'
        }`}>
        <Icon size={18} color={focused ? colors.cyan : colors.muted} />
        <TextInput
          style={inputStyle}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
        {right}
      </View>
      {error ? <Text className="ml-2 mt-1 text-xs text-red-300">{error}</Text> : null}
    </View>
  );
}

export function Section({ title }: { title: string }) {
  return <Text className="mb-3 mt-5 px-5 text-xs font-bold uppercase tracking-widest text-slate-400">{title}</Text>;
}

/** Fila que se toca para hacer algo: icono, título, explicación y flecha */
export function ActionRow({ icon: Icon, title, subtitle, onPress, tone = 'plain' }: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
  tone?: 'plain' | 'highlight' | 'danger';
}) {
  const color = tone === 'danger' ? '#fca5a5' : '#22d3ee';
  const box = {
    plain: 'border-white/10 bg-white/5',
    highlight: 'border-cyan-400/30 bg-cyan-400/10',
    danger: 'border-red-400/25 bg-red-500/10',
  }[tone];
  return (
    <Pressy label={`${title}. ${subtitle}`} onPress={onPress}>
      <View className={`flex-row items-center gap-3 rounded-2xl border p-4 ${box}`}>
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: `${color}22` }}>
          <Icon size={20} color={color} />
        </View>
        <View className="flex-1">
          <Text className={`text-base font-bold ${tone === 'danger' ? 'text-red-300' : 'text-white'}`}>{title}</Text>
          <Text className="text-xs leading-4 text-slate-400">{subtitle}</Text>
        </View>
        <ChevronRight size={18} color="#64748b" />
      </View>
    </Pressy>
  );
}

export function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View className="items-center gap-3 px-8 py-10">
      <Icon size={36} color={colors.muted} />
      <Text className="text-center text-sm text-slate-400">{text}</Text>
    </View>
  );
}

/** Pestañas dentro de una pantalla */
export function Segmented<T extends TextKey>({ options, value, onChange }: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
}) {
  // con cinco o más no caben a partes iguales: cada una ocupa según su texto
  const many = options.length > 4;
  return (
    <View className="mx-5 flex-row rounded-full bg-white/5 p-1">
      {options.map((option) => (
        <Pressy key={option} style={many ? { flexGrow: 1, flexShrink: 1 } : { flex: 1 }}
          label={tr(option)} onPress={() => onChange(option)}
          // Android: con fondo y recorte siempre puestos, al cambiar de pestaña no pierde las esquinas
          className={`items-center overflow-hidden rounded-full py-2.5 ${many ? 'px-1' : ''} ${value === option ? 'bg-indigo-500' : 'bg-transparent'}`}>
          <Text numberOfLines={1} adjustsFontSizeToFit
            className={`${many ? 'text-[11px]' : options.length > 3 ? 'text-xs' : 'text-sm'} font-bold ${value === option ? 'text-white' : 'text-slate-400'}`}>
            {tr(option)}
          </Text>
        </Pressy>
      ))}
    </View>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View className="mx-5 my-2 rounded-xl bg-red-500/15 p-3">
      <Text className="text-sm text-red-200">{message}</Text>
    </View>
  );
}
