// Recorrido guiado la primera vez que se entra en la app: un paso por sección, que ilumina su icono, y otro para las
// que tienen pestañas dentro, que las abre una a una y deja ver su contenido. No se puede omitir: tapa todos los toques, el botón "atrás" solo
// retrocede un paso y, si se cierra la app a medias, continúa donde estaba.
import { router, usePathname, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Keyboard, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Text } from './Text';
import { Button, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { EVENTS_ON } from '@/lib/events';
import { tap } from '@/lib/haptics';
import { colors } from '@/lib/theme';
import { readTour, saveTour, tourTabs, tourTargets } from '@/lib/tour';
import { tr, type TextKey } from '@/lib/i18n';

type Inner = { tab: TextKey; text: string };

type Step = {
  route: '/' | '/home' | '/market' | '/events' | '/publish' | '/social' | '/rooms' | '/profile';
  /** nombre de la pestaña cuyo icono se ilumina (o `bell`, la campana de Inicio, y `settings`, los ajustes del perfil) */
  tab: string;
  title: string;
  text?: string;
  /** las pestañas de dentro de esa pantalla: se ilumina su contenido y se van abriendo solas */
  inner?: Inner[];
};

/** Los de Eventos, mientras no esté oculta */
const EVENT_STEPS: Step[] = [
  {
    route: '/events', tab: 'events', title: tr('Eventos'),
    text: tr('Elige un juego, el día y la hora, e invita a tus amigos. El día antes, quienes vayan reciben un aviso.'),
  },
  {
    route: '/events', tab: 'events', title: tr('Dentro de {name}', { name: tr('Eventos') }),
    inner: [
      { tab: 'Mis eventos', text: tr('Los que organizas y tus invitaciones, para aceptarlas o rechazarlas.') },
      { tab: 'Otros eventos', text: tr('Los de los demás jugadores, con PRO.') },
      { tab: 'Historial', text: tr('Los que ya pasaron.') },
    ],
  },
];

const STEPS: Step[] = [
  {
    route: '/home', tab: 'home', title: tr('¡Bienvenido a Players!'),
    text: tr(EVENTS_ON
      ? 'En Inicio ves lo que publican los jugadores y los próximos eventos. Toca tu avatar para decir a qué juegas: tus amigos reciben un aviso.'
      : 'En Inicio ves lo que publican los jugadores. Toca tu avatar para decir a qué juegas: tus amigos reciben un aviso.'),
  },
  {
    route: '/home', tab: 'bell', title: tr('Notificaciones'),
    text: tr(EVENTS_ON ? 'Mensajes, solicitudes, eventos, Me gusta y cuándo se ponen a jugar tus amigos.'
      : 'Mensajes, solicitudes, Me gusta y cuándo se ponen a jugar tus amigos.'),
  },
  {
    route: '/', tab: 'index', title: 'Clips',
    text: tr('Los videos de todos a pantalla completa. Desliza para pasar al siguiente y toca dos veces para dar Me gusta.'),
  },
  {
    route: '/market', tab: 'market', title: tr('Tienda'),
    text: tr('Compra y vende equipo de juego usado: consolas, mandos, piezas de PC y repuestos. Guarda lo que te guste y escribe al vendedor.'),
  },
  ...(EVENTS_ON ? EVENT_STEPS : []),
  {
    route: '/publish', tab: 'publish', title: tr('Nueva publicación'),
    text: tr('Comparte algo con todos. La ves tal como quedará: toca el hueco de arriba para añadir una foto o un video y escribe debajo.'),
  },
  {
    route: '/social', tab: 'social', title: 'Social',
    text: tr('Tus amigos y tus conversaciones. Trata a todos con respeto: desde el perfil de un jugador puedes reportarlo o bloquearlo.'),
  },
  {
    route: '/social', tab: 'social', title: tr('Dentro de {name}', { name: 'Social' }),
    inner: [
      { tab: 'Amigos', text: tr('Quién está en línea. Ancla arriba a tus favoritos.') },
      { tab: 'Mensajes', text: tr('Tus chats. Mantén pulsado uno para quitarlo de la lista.') },
      { tab: 'Solicitudes', text: tr('Las que te llegan y las que has enviado.') },
      { tab: 'Buscar', text: tr('Jugadores por alias, plataforma, país o idioma.') },
    ],
  },
  {
    route: '/rooms', tab: 'rooms', title: tr('Salas'),
    text: tr('Grupos para jugar juntos, cada uno con su propio chat. Únete a una o crea la tuya con GP e invita a tus amigos.'),
  },
  {
    route: '/rooms', tab: 'rooms', title: tr('Dentro de {name}', { name: tr('Salas') }),
    inner: [
      { tab: 'Mis Salas', text: tr('Las que has creado y en las que estás.') },
      { tab: 'Otras Salas', text: tr('A las que te invitan. Con PRO, también las públicas de todos.') },
    ],
  },
  {
    route: '/profile', tab: 'profile', title: tr('Tu perfil'),
    text: tr('Toca tu avatar para cambiarlo y vuelve cada día a por tu recompensa de GP. Debajo está lo que has publicado.'),
  },
  {
    route: '/profile', tab: 'settings', title: tr('Ajustes'),
    text: tr('Aquí están tu información, la seguridad, tu suscripción y tus afiliados.'),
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
/** Cada cuánto se abre sola la siguiente pestaña de dentro */
const NEXT_TAB = 2600;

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

/** Las pestañas de dentro de la pantalla. Se abren solas, una tras otra, hasta que se toca una de la lista */
function InnerTabs({ name, tabs, maxHeight }: { name: string; tabs: Inner[]; maxHeight: number }) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => tourTabs.get(name)?.select(tabs[active].tab), [name, tabs, active]);
  // al salir, la pantalla se queda en la primera
  useEffect(() => () => tourTabs.get(name)?.select(tabs[0].tab), [name, tabs]);
  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => setActive((i) => (i + 1) % tabs.length), NEXT_TAB);
    return () => clearInterval(timer);
  }, [auto, tabs]);

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight, flexGrow: 0, marginHorizontal: -8 }}>
      {tabs.map(({ tab, text }, i) => (
        <Pressy key={tab} label={`${tr(tab)}. ${text}`} onPress={() => { setAuto(false); setActive(i); }}
          className={`overflow-hidden rounded-2xl px-3 py-2 ${i === active ? 'bg-indigo-500/30' : 'bg-transparent'}`}>
          <Text className={`text-[15px] font-bold ${i === active ? 'text-cyan-300' : 'text-white'}`}>{tr(tab)}</Text>
          <Text className="text-[13px] leading-[18px] text-slate-300">{text}</Text>
        </Pressy>
      ))}
    </ScrollView>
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

  // Busca lo que señala el paso (el icono o la fila de pestañas de dentro) y lo sigue mientras la pantalla se mueva
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval>;

    const name = `${step.inner ? 'tabs' : 'tab'}-${step.tab}`;

    async function find() {
      const [rect, origin] = await Promise.all([measure(tourTargets.get(name)), measure(root.current)]);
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
  let light: Rect | null = target && {
    x: Math.max(2, target.x - PAD),
    y: Math.max(2, target.y - PAD),
    width: Math.min(size.width - 4, target.width + PAD * 2),
    height: target.height + PAD * 2,
  };

  // La tarjeta va encima del icono (o debajo, si está en lo alto de la pantalla); con pestañas de dentro, abajo del todo; si no se ha encontrado nada, centrada
  const cardWidth = Math.min(size.width - 32, 400);
  const cardHeight = card.index === index ? card.height : 0;
  let top = (size.height - cardHeight) / 2;
  let left = (size.width - cardWidth) / 2;
  let arrowX = 0;
  let below = false;
  if (light && step.inner) {
    top = Math.max(insets.top + 8, size.height - Math.max(insets.bottom, 12) - 8 - cardHeight);
    // se ilumina también el contenido, hasta la tarjeta: así se ve cambiar al pasar de una pestaña a otra
    light = {
      x: 8, y: light.y, width: size.width - 16,
      height: cardHeight ? Math.max(light.height, top - GAP - light.y) : light.height,
    };
  } else if (light) {
    const center = light.x + light.width / 2;
    left = Math.min(Math.max(16, center - cardWidth / 2), size.width - 16 - cardWidth);
    arrowX = Math.min(Math.max(24, center - left - ARROW / 2), cardWidth - 24 - ARROW);
    below = light.y + light.height / 2 < size.height / 2;
    top = below ? light.y + light.height + GAP : Math.max(insets.top + 8, light.y - GAP - cardHeight);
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
          fill="#02030c" fillOpacity={0.74} fillRule="evenodd" />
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
            {light && !step.inner && <View style={[styles.arrow, { left: arrowX }, below ? { top: -ARROW / 2 } : { bottom: -ARROW / 2 }]} />}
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
              {step.inner ? (
                <InnerTabs name={step.tab} tabs={step.inner} maxHeight={size.height * 0.36} />
              ) : (
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: size.height * 0.28, flexGrow: 0 }}>
                  <Text className="text-[15px] leading-6 text-slate-300">{step.text}</Text>
                </ScrollView>
              )}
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
