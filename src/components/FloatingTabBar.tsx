// Barra de pestañas flotante con desenfoque (iOS y Android): solo iconos y el ranking en el centro.
// En Android, expo-blur necesita que el contenido a desenfocar esté dentro de un
// BlurTargetView y que el BlurView quede fuera de él. Cada pestaña registra el suyo.
import { BlurTargetView, BlurView } from 'expo-blur';
import type { Tabs } from 'expo-router';
import { Lock, type LucideIcon } from 'lucide-react-native';
import {
  createContext, useContext, useEffect, useRef, useState,
  type ComponentProps, type ComponentRef, type ReactNode, type RefObject,
} from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tap } from '@/lib/haptics';
import { tourRef } from '@/lib/tour';
import { colors } from '@/lib/theme';

type Target = RefObject<ComponentRef<typeof View> | null>;
type Targets = Record<string, Target>;
const TargetsContext = createContext<{ targets: Targets; register: (name: string, ref: Target) => void }>({
  targets: {},
  register: () => {},
});

export function BlurTargetsProvider({ children }: { children: ReactNode }) {
  const [targets, setTargets] = useState<Targets>({});
  const [register] = useState(
    () => (name: string, ref: Target) => setTargets((t) => ({ ...t, [name]: ref })),
  );
  return <TargetsContext.Provider value={{ targets, register }}>{children}</TargetsContext.Provider>;
}

/** Envuelve el contenido de cada pestaña para que la barra pueda desenfocarlo */
export function TabScene({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  const { register } = useContext(TargetsContext);
  useEffect(() => register(name, ref), [name, register]);
  return (
    <BlurTargetView ref={ref} style={{ flex: 1, backgroundColor: colors.night }}>
      {children}
    </BlurTargetView>
  );
}

const HEIGHT = 62;
const GOLD = '#fbbf24';

/** Espacio inferior que debe dejar el contenido para no quedar tapado */
export function useTabSpace() {
  return HEIGHT + Math.max(useSafeAreaInsets().bottom, 12) + 16;
}

export type TabInfo = {
  icon: LucideIcon;
  /** no se ve: es el nombre para los lectores de pantalla */
  title: string;
  badge?: number;
  /** botón destacado del centro de la barra */
  center?: boolean;
  locked?: boolean;
};

function Item({ name, info, focused, onPress }: {
  name: string;
  info: TabInfo;
  focused: boolean;
  onPress: () => void;
}) {
  const t = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    t.set(withSpring(focused ? 1 : 0, { damping: 14, stiffness: 190 }));
  }, [focused, t]);
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.value * 0.15 }, { translateY: -t.value }] }));
  const pill = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.6 + t.value * 0.4 }] }));
  const Icon = info.icon;

  if (info.center) {
    return (
      <Pressable ref={tourRef(`tab-${name}`)} style={styles.center} onPress={onPress} accessibilityRole="tab"
        accessibilityState={{ selected: focused }} accessibilityLabel={info.title}>
        <Animated.View style={[styles.orb, focused && styles.orbOn, icon]}>
          <Icon size={24} color={focused ? '#1c1303' : GOLD} />
          {info.locked && (
            <View style={styles.lock}>
              <Lock size={9} color={GOLD} strokeWidth={3} />
            </View>
          )}
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <Pressable ref={tourRef(`tab-${name}`)} style={styles.item} onPress={onPress} accessibilityRole="tab"
      accessibilityState={{ selected: focused }} accessibilityLabel={info.title}>
      <Animated.View style={[styles.pill, pill]} />
      <Animated.View style={icon}>
        <Icon size={24} color={focused ? colors.cyan : '#94a3b8'} />
        {!!info.badge && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{info.badge > 99 ? '99+' : info.badge}</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export function FloatingTabBar({ state, emitter, navigateToTab, tabs }: TabBarProps & { tabs: Record<string, TabInfo> }) {
  const insets = useSafeAreaInsets();
  const { targets } = useContext(TargetsContext);
  const [keyboard, setKeyboard] = useState(false);
  const active = state.routes[state.index].name;
  const target = targets[active];

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboard) return null;

  const items = state.routes.map((route, index) => {
    const info = tabs[route.name];
    if (!info) return null;
    const focused = state.index === index;
    return (
      <Item key={route.key} name={route.name} info={info} focused={focused}
        onPress={() => {
          tap();
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }} />
    );
  });
  const middle = state.routes.findIndex((route) => tabs[route.name]?.center);

  return (
    <View style={[styles.bar, { bottom: Math.max(insets.bottom, 12) }]}>
      {/* La clave fuerza a enlazar el nuevo contenido al cambiar de pestaña */}
      <BlurView
        key={target ? active : 'sin-destino'}
        style={StyleSheet.absoluteFill}
        tint="dark"
        intensity={55}
        blurTarget={target}
        // Android: solo se pide desenfoque cuando ya hay contenido que desenfocar
        blurMethod={target ? 'dimezisBlurViewSdk31Plus' : 'none'}
      />
      {/* dos mitades iguales: el botón queda justo en el centro aunque haya distinto número a cada lado */}
      <View style={styles.row}>
        <View style={styles.side}>{items.slice(0, middle)}</View>
        {items[middle]}
        <View style={styles.side}>{items.slice(middle + 1)}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: 14, right: 14, height: HEIGHT, borderRadius: 30, overflow: 'hidden',
    borderWidth: 1, borderColor: '#ffffff24',
  },
  // Velo oscuro: da contraste y sirve de fondo donde Android no puede desenfocar
  row: { flex: 1, flexDirection: 'row', paddingHorizontal: 6, backgroundColor: '#0a0c1f66' },
  side: { flex: 1, flexDirection: 'row' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // con cuatro pestañas a un lado cada una mide poco más de 32: el círculo no debe pisar a la vecina
  pill: { position: 'absolute', width: 38, height: 38, borderRadius: 19, backgroundColor: '#ffffff1c' },
  center: { width: 56, alignItems: 'center', justifyContent: 'center' },
  orb: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: '#fbbf2480', backgroundColor: '#fbbf241f',
  },
  orbOn: { backgroundColor: GOLD, borderColor: GOLD },
  lock: {
    position: 'absolute', right: -2, bottom: -2, width: 17, height: 17, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a0c1f', borderWidth: 1, borderColor: GOLD,
  },
  badge: {
    position: 'absolute', top: -6, right: -9, minWidth: 17, height: 17, borderRadius: 9,
    paddingHorizontal: 4, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
});
