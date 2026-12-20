// Recorrido guiado la primera vez que se entra en la app: un paso por pestaña. Oscurece la
// pantalla, ilumina su icono y la explica. No se puede omitir: tapa todos los toques, el botón "atrás" solo
// retrocede un paso y, si se cierra la app a medias, continúa donde estaba.
import { router, usePathname, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  BackHandler, Keyboard, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { tap } from '@/lib/haptics';
import { colors } from '@/lib/theme';
import { readTour, saveTour, tourTargets } from '@/lib/tour';
import { tr } from '@/lib/i18n';

type Step = {
  route: '/' | '/games' | '/rooms' | '/events' | '/social' | '/ranking' | '/messages' | '/notifications' | '/profile';
  /** nombre de la pestaña cuyo icono se ilumina */
  tab: string;
  title: string;
  text: string;
};

const STEPS: Step[] = [
  {
    route: '/', tab: 'index', title: tr('¡Bienvenido a Players!'),
    text: tr('En Inicio tienes tus GP, la recompensa diaria, las salas, tus juegos favoritos y a qué juegan tus amigos.'),
  },
  {
    route: '/games', tab: 'games', title: tr('Juegos'),
    text: tr('Marca con la estrella tus juegos favoritos para tenerlos en Inicio. Entra en uno y pulsa «Estoy jugando»: tus amigos reciben un aviso y puedes invitarlos.'),
  },
  {
    route: '/rooms', tab: 'rooms', title: tr('Salas'),
    text: tr('Crea tu sala con GP e invita a tus amigos; con PRO también ves y te unes a las salas de todos. Cada sala tiene su propio chat, y puedes silenciarlo.'),
  },
  {
    route: '/events', tab: 'events', title: tr('Eventos'),
    text: tr('Elige un juego, el día y la hora, e invita a tus amigos: cada uno acepta o rechaza y, el día antes, quienes vayan reciben un aviso. Con PRO ves también los eventos de los demás.'),
  },
  {
    route: '/ranking', tab: 'ranking', title: 'Ranking',
    text: tr('Los PRO Player compiten por sus GP. Puedes hacerte PRO desde tu perfil.'),
  },
  {
    route: '/social', tab: 'social', title: 'Social',
    text: tr('Tus amigos, las solicitudes y el buscador de jugadores.'),
  },
  {
    route: '/messages', tab: 'messages', title: tr('Mensajes'),
    text: tr('Chatea con tus amigos. Trata a todos con respeto: desde su perfil puedes reportar o bloquear.'),
  },
  {
    route: '/notifications', tab: 'notifications', title: tr('Notificaciones'),
    text: tr('Mensajes, solicitudes, eventos y cuándo se ponen a jugar tus amigos.'),
  },
  {
    route: '/profile', tab: 'profile', title: tr('Tu perfil'),
    text: tr('Elige tu avatar, añade tus cuentas de juego y ajusta tu privacidad y seguridad.'),
  },
];

/** Si toca enseñarlo y si ya puede empezar */
export function useTour(splashDone: boolean) {
  const { session, profile } = useAuth();
  const { ready, syncError } = useAppData();
  const online = useOnline();
  const userId = session?.user.id ?? '';
  const progress = useLocal(() => (userId ? readTour(userId) : null), userId);
  const pending = !!userId && progress !== 'done';
  // empieza con la app ya cargada y la plataforma elegida; una vez empezado no se interrumpe
  const active = pending && splashDone && !!profile && profile.platform !== ''
    && (typeof progress === 'number' || ready || !online || !!syncError);
  return { pending, active, userId, step: typeof progress === 'number' ? progress : 0 };
}

type Rect = { x: number; y: number; width: number; height: number };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const same = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && (['x', 'y', 'width', 'height'] as const).every((k) => Math.abs(a[k] - b[k]) < 1));

/** Posición en la ventana; null si no está a la vista todavía */
const measure = (node: ComponentRef<typeof View> | null | undefined) => new Promise<Rect | null>((resolve) => {
  if (!node) return resolve(null);
  const timeout = setTimeout(() => resolve(null), 300); // si nunca responde, no se queda atascado
  node.measureInWindow((x, y, width, height) => {
    clearTimeout(timeout);
    resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
  });
});

const PAD = 8;
const GAP = 14;
const ARROW = 16;
const RADIUS = 24;

/** Rectángulo de esquinas redondeadas como trazado SVG (el agujero del foco) */
function hole({ x, y, width, height }: Rect, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  return `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}`
    + `A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}`
    + `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/** Borde del foco, que late suavemente */
function Halo({ rect }: { rect: Rect }) {
  const t = useSharedValue(1);
  useEffect(() => {
    t.set(withRepeat(withTiming(0.35, { duration: 900 }), -1, true));
  }, [t]);
  const pulse = useAnimatedStyle(() => ({ opacity: t.get() }));
  return (
    <Animated.View
      style={[{
        position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height,
        borderRadius: Math.min(RADIUS, rect.height / 2), borderWidth: 2, borderColor: colors.cyan,
      }, pulse]}
    />
  );
}

export function Tour({ userId, step: saved }: { userId: string; step: number }) {
  const index = Math.min(saved, STEPS.length - 1);
  const step = STEPS[index];
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const root = useRef<ComponentRef<typeof View> | null>(null);
  const [size, setSize] = useState({ width: windowWidth, height: windowHeight });
  const [spot, setSpot] = useState<{ index: number; rect: Rect | null } | null>(null);
  const [card, setCard] = useState({ index: -1, height: 0 });

  const go = useCallback((next: number) => {
    tap();
    saveTour(userId, next < STEPS.length ? next : 'done');
  }, [userId]);

  useEffect(() => {
    Keyboard.dismiss();
    saveTour(userId, index); // a partir de aquí se continúa aunque se cierre la app
  }, [userId, index]);

  // cada paso tiene su pantalla; si algo la cambia (p. ej. tocar un aviso), se vuelve
  useEffect(() => {
    if (pathname === step.route) return;
    if (router.canDismiss()) router.dismissAll();
    router.navigate(step.route as Href);
  }, [pathname, step]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) go(index - 1);
      return true; // no se sale del recorrido
    });
    return () => back.remove();
  }, [index, go]);

  // Busca el icono del paso y lo sigue mientras la pantalla se mueva
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval>;

    async function find() {
      const [rect, origin] = await Promise.all([measure(tourTargets.get(`tab-${step.tab}`)), measure(root.current)]);
      return rect && { ...rect, x: rect.x - (origin?.x ?? 0), y: rect.y - (origin?.y ?? 0) };
    }

    async function locate() {
      let previous: Rect | null = null;
      // hasta que deja de moverse (la primera vez, la barra aún puede estar entrando)
      for (let attempt = 0; attempt < 30 && !cancelled; attempt++) {
        await wait(130);
        const rect = await find();
        if (!rect) continue;
        if (previous && same(previous, rect)) return rect;
        previous = rect;
      }
      return previous;
    }

    locate().catch(() => null).then((found) => {
      if (cancelled) return;
      setSpot({ index, rect: found });
      timer = setInterval(async () => {
        const rect = await find();
        if (!cancelled) setSpot((s) => (s?.index === index && same(s.rect, rect) ? s : { index, rect }));
      }, 500);
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [index, step, windowWidth, windowHeight]);

  const shown = spot?.index === index;
  const target = shown ? spot.rect : null;
  const light = target && {
    x: Math.max(2, target.x - PAD),
    y: Math.max(2, target.y - PAD),
    width: Math.min(size.width - 4, target.width + PAD * 2),
    height: target.height + PAD * 2,
  };

  // La tarjeta va encima del icono; si no se ha encontrado, centrada
  const cardWidth = Math.min(size.width - 32, 400);
  const cardHeight = card.index === index ? card.height : 0;
  let top = (size.height - cardHeight) / 2;
  let left = (size.width - cardWidth) / 2;
  let arrowX = 0;
  if (light) {
    const center = light.x + light.width / 2;
    left = Math.min(Math.max(16, center - cardWidth / 2), size.width - 16 - cardWidth);
    arrowX = Math.min(Math.max(24, center - left - ARROW / 2), cardWidth - 24 - ARROW);
    top = Math.max(insets.top + 8, light.y - GAP - cardHeight);
  }

  const first = index === 0;
  const last = index === STEPS.length - 1;

  return (
    <Animated.View
      ref={root}
      entering={FadeIn.duration(250)}
      collapsable={false}
      accessibilityViewIsModal
      // se queda con todos los toques: nada de debajo responde
      onStartShouldSetResponder={() => true}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={StyleSheet.absoluteFill}>
      <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill}>
        <Path d={`M0 0H${size.width}V${size.height}H0Z${light ? hole(light, RADIUS) : ''}`}
          fill="#02030c" fillOpacity={0.86} fillRule="evenodd" />
      </Svg>
      {light && <Halo rect={light} />}

      {shown && (
        // la entrada va en la vista de dentro: en la misma que la opacidad, la sobrescribiría
        <View
          key={index}
          accessibilityLiveRegion="polite"
          onLayout={(e) => setCard({ index, height: e.nativeEvent.layout.height })}
          style={{ position: 'absolute', top, left, width: cardWidth, opacity: cardHeight ? 1 : 0 }}>
          <Animated.View entering={FadeIn.duration(220)}>
            {light && <View style={[styles.arrow, { left: arrowX, bottom: -ARROW / 2 }]} />}
            <View className="gap-3 rounded-[26px] border border-white/10 bg-panel p-5">
              <View className="flex-row items-center gap-1" accessibilityLabel={tr('Paso {i} de {n}', { i: index + 1, n: STEPS.length })}>
                {STEPS.map((s, i) => (
                  <View key={s.title}
                    style={{ height: 6, borderRadius: 3, width: i === index ? 18 : 6, backgroundColor: i <= index ? colors.cyan : '#ffffff2e' }} />
                ))}
                <Text className="ml-auto text-xs font-bold text-slate-500">{index + 1}/{STEPS.length}</Text>
              </View>
              <Text className="text-xl font-black text-white">{step.title}</Text>
              {/* con letra muy grande se desplaza el texto: el botón siempre queda a la vista */}
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: size.height * 0.28, flexGrow: 0 }}>
                <Text className="text-[15px] leading-6 text-slate-300">{step.text}</Text>
              </ScrollView>
              <View className="mt-1 flex-row items-center justify-between gap-3">
                {first ? <View /> : (
                  <Pressy label={tr('Anterior')} onPress={() => go(index - 1)} className="py-3 pr-4">
                    <Text className="text-base font-bold text-slate-400">{tr('Anterior')}</Text>
                  </Pressy>
                )}
                <View style={first ? { flex: 1 } : { minWidth: 150 }}>
                  <Button title={last ? tr('Empezar a jugar') : tr('Siguiente')} onPress={() => go(index + 1)} />
                </View>
              </View>
            </View>
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  arrow: {
    position: 'absolute', width: ARROW, height: ARROW, backgroundColor: colors.panel,
    transform: [{ rotate: '45deg' }],
  },
});
