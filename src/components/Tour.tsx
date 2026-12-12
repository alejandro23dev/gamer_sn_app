// Recorrido guiado la primera vez que se entra en la app. Oscurece la pantalla, ilumina cada
// elemento y lo explica. No se puede omitir: tapa todos los toques, el botón "atrás" solo
// retrocede un paso y, si se cierra la app a medias, continúa donde estaba.
import { router, usePathname, type Href } from 'expo-router';
import { Gamepad2, PartyPopper, type LucideIcon } from 'lucide-react-native';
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
import { readTour, saveTour, setTourView, tourScrollers, tourTargets } from '@/lib/tour';

type Step = {
  route: '/' | '/games' | '/social' | '/ranking' | '/messages' | '/notifications' | '/profile';
  /** elemento que se ilumina; sin él la tarjeta va centrada */
  target?: string;
  /** pestaña interna que debe estar abierta */
  view?: string;
  /** el elemento está dentro de una lista que quizá haya que desplazar */
  scroll?: boolean;
  radius?: number;
  icon?: LucideIcon;
  title: string;
  text: string;
};

const STEPS: Step[] = [
  {
    route: '/', icon: Gamepad2, title: '¡Bienvenido a Players!',
    text: 'Aquí encuentras con quién jugar. Antes de empezar te enseñamos, en un par de minutos, dónde está cada cosa.',
  },
  {
    route: '/', target: 'tabbar', radius: 30, title: 'Muévete por la app',
    text: 'De izquierda a derecha: Inicio, Juegos, Social, Ranking (en el centro), Mensajes, Notificaciones '
      + 'y Perfil. Los números te avisan de lo que tienes pendiente.',
  },
  {
    route: '/', target: 'home-gp', radius: 24, title: 'Tus Gamer Points',
    text: 'Ganas GP con tu racha diaria, al añadir tus cuentas de juego y al hacer amigos. Aquí ves tu saldo.',
  },
  {
    route: '/', target: 'home-daily', scroll: true, radius: 26, title: 'Recompensa diaria',
    text: 'Reclámala cada día: la cantidad sube durante 7 días seguidos. Si faltas un día, vuelve a empezar.',
  },
  {
    route: '/', target: 'home-games', scroll: true, title: 'Tus juegos',
    text: 'Desliza para elegir uno y toca la portada para entrar. La estrella lo marca como favorito y sale el primero.',
  },
  {
    route: '/', target: 'home-friends', scroll: true, title: 'Amigos en línea',
    text: 'Quien está conectado tiene ondas verdes alrededor de su avatar. Tócalo para ver su perfil.',
  },
  {
    route: '/games', target: 'games-search', title: 'Todos los juegos',
    text: 'Busca por nombre o género. El número con el punto verde indica cuántos están jugando ahora.',
  },
  {
    route: '/games', target: 'games-first', title: 'Di a qué estás jugando',
    text: 'Entra en un juego y pulsa «Estoy jugando»: tus amigos reciben un aviso y puedes invitarlos a unirse.',
  },
  {
    route: '/social', target: 'social-tabs', view: 'Amigos', radius: 24, title: 'Tu gente',
    text: 'Tus amigos, quién está en línea, las solicitudes que recibes o envías y el buscador de jugadores.',
  },
  {
    route: '/social', target: 'social-search', view: 'Buscar', scroll: true, title: 'Encuentra jugadores',
    text: 'Busca por alias, gamertag, PSN ID o Steam, y filtra por plataforma, país e idioma. Envíales una solicitud.',
  },
  {
    route: '/ranking', target: 'tab-ranking', radius: 30, title: 'Ranking de jugadores',
    text: 'El botón del centro. Aquí compiten los PRO Player por los GP que han ganado; sin PRO lo verás con candado.',
  },
  {
    route: '/messages', target: 'tab-messages', radius: 24, title: 'Chatea con tus amigos',
    text: 'Verás si cada mensaje está enviado, recibido o leído, y puedes editarlo o borrarlo durante la primera hora. '
      + 'Trata a los demás con respeto: desde su perfil puedes reportar o bloquear.',
  },
  {
    route: '/notifications', target: 'tab-notifications', radius: 24, title: 'Tus notificaciones',
    text: 'Los últimos 25 avisos: mensajes, solicitudes y cuándo se ponen a jugar tus amigos. '
      + 'También se ven sin conexión. Mantén pulsada una para eliminarla.',
  },
  {
    route: '/profile', target: 'profile-avatar', scroll: true, radius: 40, title: 'Tu avatar',
    text: 'Toca aquí para elegir tu personaje y su color. Así te reconocerán los demás.',
  },
  {
    route: '/profile', target: 'profile-alias', scroll: true, radius: 24, title: 'Copia tu alias',
    text: 'Toca el icono de copiar y envíalo a quien quieras. Como es único, te encuentran al momento.',
  },
  {
    route: '/profile', target: 'profile-info', view: 'Información', scroll: true, title: 'Tu información',
    text: 'El alias solo se puede cambiar una vez cada 30 días. Completa plataforma, país e idiomas para que te encuentren.',
  },
  {
    route: '/profile', target: 'profile-accounts', view: 'Cuentas', scroll: true, title: 'Tus cuentas de juego',
    text: 'Añade Steam, Xbox y PlayStation para que te agreguen allí. El icono de copiar sirve para enviarlas.',
  },
  {
    route: '/profile', target: 'profile-privacy', view: 'Seguridad', scroll: true, title: 'Tu privacidad',
    text: 'Si desactivas «Mostrar en línea», nadie ve si estás conectado, cuándo lo estuviste ni a qué juegas.',
  },
  {
    route: '/profile', target: 'profile-security', view: 'Seguridad', scroll: true, title: 'Protege tu cuenta',
    text: 'Activa la verificación en dos pasos. En esta pestaña también cambias la contraseña, '
      + 'ves a quién has bloqueado y puedes eliminar la cuenta.',
  },
  {
    route: '/profile', target: 'profile-pro', view: 'Suscripción', scroll: true, title: 'Hazte PRO Player',
    text: 'Se paga con tus GP y dura 30 días: sin anuncios, avatares exclusivos, insignia del mando de oro, '
      + 'alias cada 15 días, sales primero en las búsquedas y entras en el ranking.',
  },
  {
    route: '/', icon: PartyPopper, title: '¡Listo para jugar!',
    text: 'Ya conoces lo esencial. Marca a qué estás jugando y encuentra compañeros.',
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

/** Rectángulo de esquinas redondeadas como trazado SVG (el agujero del foco) */
function hole({ x, y, width, height }: Rect, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  return `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}`
    + `A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}`
    + `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/** Borde del foco, que late suavemente */
function Halo({ rect, radius }: { rect: Rect; radius: number }) {
  const t = useSharedValue(1);
  useEffect(() => {
    t.set(withRepeat(withTiming(0.35, { duration: 900 }), -1, true));
  }, [t]);
  const pulse = useAnimatedStyle(() => ({ opacity: t.get() }));
  return (
    <Animated.View
      style={[{
        position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height,
        borderRadius: Math.min(radius, rect.height / 2), borderWidth: 2, borderColor: colors.cyan,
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
    if (next < STEPS.length) return saveTour(userId, next);
    tourScrollers.forEach((list) => list.scrollTo({ y: 0, animated: false }));
    saveTour(userId, 'done');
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
    setTourView(step.view ? { route: step.route, view: step.view } : null);
    return () => setTourView(null);
  }, [step]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) go(index - 1);
      return true; // no se sale del recorrido
    });
    return () => back.remove();
  }, [index, go]);

  // Busca el elemento del paso, lo pone a la vista y lo sigue mientras la pantalla se mueva
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval>;

    async function find() {
      if (!step.target) return null;
      const [rect, origin] = await Promise.all([measure(tourTargets.get(step.target)), measure(root.current)]);
      // a medio cambiar de pestaña está fuera de la pantalla
      if (!rect || rect.x < -1 || rect.x + rect.width > windowWidth + 1) return null;
      return { ...rect, x: rect.x - (origin?.x ?? 0), y: rect.y - (origin?.y ?? 0) };
    }

    async function locate() {
      if (!step.target) return null;
      const list = step.scroll ? tourScrollers.get(step.route) : undefined;
      list?.scrollTo({ y: 0, animated: false });
      let previous: Rect | null = null;
      let scrolled = false;
      // hasta que deja de moverse (animaciones de entrada, cambio de pestaña)
      for (let attempt = 0; attempt < 30 && !cancelled; attempt++) {
        await wait(130);
        const rect = await find();
        if (!rect) continue;
        const scroller = step.scroll ? tourScrollers.get(step.route) : undefined;
        if (scroller && !scrolled && rect.y + rect.height > windowHeight - 260) {
          scrolled = true;
          scroller.scrollTo({ y: Math.max(0, rect.y - insets.top - 90), animated: false });
          previous = null;
          continue;
        }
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
  }, [index, step, windowWidth, windowHeight, insets.top]);

  const shown = spot?.index === index;
  const target = shown ? spot.rect : null;
  const light = target && {
    x: Math.max(2, target.x - PAD),
    y: Math.max(2, target.y - PAD),
    width: Math.min(size.width - 4, target.width + PAD * 2),
    height: target.height + PAD * 2,
  };
  const radius = step.radius ?? 22;

  // La tarjeta va debajo del elemento; si no cabe, encima
  const cardWidth = Math.min(size.width - 32, 400);
  const cardHeight = card.index === index ? card.height : 0;
  const bottomLimit = size.height - insets.bottom - 12;
  let top = (size.height - cardHeight) / 2;
  let left = (size.width - cardWidth) / 2;
  let arrow: 'up' | 'down' | null = null;
  let arrowX = 0;
  if (light) {
    const center = light.x + light.width / 2;
    left = Math.min(Math.max(16, center - cardWidth / 2), size.width - 16 - cardWidth);
    arrowX = Math.min(Math.max(24, center - left - ARROW / 2), cardWidth - 24 - ARROW);
    const below = light.y + light.height + GAP;
    const above = light.y - GAP - cardHeight;
    if (below + cardHeight <= bottomLimit) [top, arrow] = [below, 'up'];
    else if (above >= insets.top + 8) [top, arrow] = [above, 'down'];
    else top = bottomLimit - cardHeight; // elemento muy grande: la tarjeta lo tapa en parte
  }

  const first = index === 0;
  const last = index === STEPS.length - 1;
  const Icon = step.icon;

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
        <Path d={`M0 0H${size.width}V${size.height}H0Z${light ? hole(light, radius) : ''}`}
          fill="#02030c" fillOpacity={0.86} fillRule="evenodd" />
      </Svg>
      {light && <Halo rect={light} radius={radius} />}

      {shown && (
        <Animated.View
          key={index}
          entering={FadeIn.duration(220)}
          accessibilityLiveRegion="polite"
          onLayout={(e) => setCard({ index, height: e.nativeEvent.layout.height })}
          style={{ position: 'absolute', top, left, width: cardWidth, opacity: cardHeight ? 1 : 0 }}>
          {arrow && (
            <View style={[styles.arrow, { left: arrowX }, arrow === 'up' ? { top: -ARROW / 2 } : { bottom: -ARROW / 2 }]} />
          )}
          <View className="gap-3 rounded-[26px] border border-white/10 bg-panel p-5">
            <View className="flex-row items-center gap-1" accessibilityLabel={`Paso ${index + 1} de ${STEPS.length}`}>
              {STEPS.map((s, i) => (
                <View key={s.title}
                  style={{ height: 6, borderRadius: 3, width: i === index ? 18 : 6, backgroundColor: i <= index ? colors.cyan : '#ffffff2e' }} />
              ))}
              <Text className="ml-auto text-xs font-bold text-slate-500">{index + 1}/{STEPS.length}</Text>
            </View>
            {Icon && (
              <View className="mt-1 h-16 w-16 items-center justify-center self-center rounded-full bg-cyan-400/15">
                <Icon size={32} color={colors.cyan} />
              </View>
            )}
            <Text className={`text-xl font-black text-white ${Icon ? 'text-center' : ''}`}>{step.title}</Text>
            {/* con letra muy grande se desplaza el texto: el botón siempre queda a la vista */}
            <ScrollView style={{ maxHeight: size.height * 0.28, flexGrow: 0 }}>
              <Text className={`text-[15px] leading-6 text-slate-300 ${Icon ? 'text-center' : ''}`}>{step.text}</Text>
            </ScrollView>
            <View className="mt-1 flex-row items-center justify-between gap-3">
              {first || last ? <View /> : (
                <Pressy label="Anterior" onPress={() => go(index - 1)} className="py-3 pr-4">
                  <Text className="text-base font-bold text-slate-400">Anterior</Text>
                </Pressy>
              )}
              <View style={first || last ? { flex: 1 } : { minWidth: 150 }}>
                <Button title={first ? 'Comenzar' : last ? 'Empezar a jugar' : 'Siguiente'} onPress={() => go(index + 1)} />
              </View>
            </View>
          </View>
        </Animated.View>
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
