import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Check, ChevronDown, CircleHelp, Eye, EyeOff, Gamepad2, Globe, Languages, Lock, LogOut, Pencil, Power, Vibrate,
  VibrateOff,
} from 'lucide-react-native';
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, Switch, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { Affiliates } from '@/components/Affiliates';
import { AliasEditor } from '@/components/AliasEditor';
import { Avatar, avatarColors } from '@/components/Avatar';
import { avatarKey, avatarList } from '@/components/avatars';
import { BlockedUsers } from '@/components/BlockedUsers';
import { ChangePassword } from '@/components/ChangePassword';
import { CopyButton } from '@/components/CopyButton';
import { DeleteAccount } from '@/components/DeleteAccount';
import { showDialog } from '@/components/Dialog';
import { FeedbackButton } from '@/components/FeedbackButton';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { DailyReward } from '@/components/DailyReward';
import { GpChip } from '@/components/Gp';
import { PlatformHelp } from '@/components/PlatformHelp';
import { PlatformBadge, PlatformPicker } from '@/components/platforms';
import { PostList } from '@/components/PostList';
import { PrivacyLink, TermsLink } from '@/components/PrivacyLink';
import { PickerSheet, Sheet } from '@/components/Sheet';
import { Subscription } from '@/components/Subscription';
import { ProfileSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { TwoFactor } from '@/components/TwoFactor';
import { ActionRow, Background, Button, Field, Header, Pressy, Section, Segmented } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useAutoSave } from '@/hooks/useAutoSave';
import { usePlayerPosts } from '@/hooks/useFeed';
import { useLocal } from '@/hooks/useLocal';
import { accountView, cleanSteam, steamPath } from '@/lib/accounts';
import { checkVideos } from '@/lib/autoplay';
import { readVibration, saveVibration, tap } from '@/lib/haptics';
import { countPending, getPending, readCache, setPending } from '@/lib/local';
import { overlayAccounts } from '@/lib/overlay';
import { COUNTRIES, LANGUAGES, countryName, flag, languageName } from '@/lib/places';
import { isPro } from '@/lib/pro';
import { useTourTabs } from '@/lib/tour';
import type { LinkedAccount, Player, Provider } from '@/lib/types';
import { lang, tr } from '@/lib/i18n';

const DEFAULT_BIO = 'Estoy en Players!'; // igual que en db.sql

const TABS = ['Información', 'Publicaciones', 'Seguridad', 'Suscripción', 'Afiliados'] as const;

type Picker = 'country' | 'lang_primary' | 'lang_secondary';

function HelpButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressy label={tr('Cómo enlazar {name}', { name })} onPress={onPress}
      className="h-9 w-9 items-center justify-center rounded-full bg-cyan-400/15">
      <CircleHelp size={20} color="#22d3ee" />
    </Pressy>
  );
}

/** Copia la cuenta tal como la pegaría un amigo (un enlace de Steam, completo) */
function CopyAccount({ provider, name, value }: { provider: Provider; name: string; value: string }) {
  const text = value.trim();
  const copy = text
    ? accountView({ user_id: '', provider, external_id: text, external_name: text, verified: false }).copy
    : '';
  return <CopyButton text={copy} label={tr('Copiar tu cuenta de {name}', { name })} />;
}

function PlatformCard({ name, onHelp, children }: { name: string; onHelp: () => void; children: ReactNode }) {
  return (
    <View className="mx-5 mb-3 gap-3 rounded-2xl bg-white/5 p-4">
      <View className="flex-row items-center gap-3">
        <Text className="text-base font-bold text-white">{name}</Text>
        <HelpButton name={name} onPress={onHelp} />
      </View>
      {children}
    </View>
  );
}

function Selector({ label, value, placeholder, icon, onPress }: {
  label: string;
  value: string;
  placeholder: string;
  icon: ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressy label={label} onPress={onPress}>
      <View className="h-14 flex-row items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4">
        {icon}
        <View className="flex-1">
          <Text className="text-[11px] text-slate-400">{label}</Text>
          <Text className={`text-base ${value ? 'text-white' : 'text-slate-500'}`} numberOfLines={1}>
            {value || placeholder}
          </Text>
        </View>
        <ChevronDown size={18} color="#64748b" />
      </View>
    </Pressy>
  );
}

function ProfileForm({ profile }: { profile: Player }) {
  const { session, refreshProfile, signOut } = useAuth();
  const { gameById, refresh } = useAppData();
  const tabSpace = useTabSpace();
  const me = session!.user.id;
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [help, setHelp] = useState<Provider | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Información');
  // se piden al abrir su pestaña
  const wall = usePlayerPosts(me, tab === 'Publicaciones');
  // el recorrido de bienvenida sube sus pestañas a la vista. El hueco de más al final deja subirlas aunque haya poco debajo
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const above = useRef(0); // el alto de lo que va encima de las pestañas
  const { height } = useWindowDimensions();
  const [touring, setTouring] = useState(false);
  const reveal = useCallback((on: boolean) => {
    setTouring(on);
    scroll.current?.scrollTo({ y: on ? above.current + 12 : 0, animated: false });
  }, []);
  useTourTabs('profile', setTab, reveal);
  const pro = isPro(profile);
  const [vibration, setVibration] = useState(readVibration);

  // otras pantallas pueden abrir una pestaña concreta (p. ej. el ranking bloqueado)
  const { tab: requested } = useLocalSearchParams<{ tab?: string }>();
  useFocusEffect(
    useCallback(() => {
      const next = TABS.find((item) => item === requested);
      if (!next) return;
      setTab(next);
      router.setParams({ tab: undefined });
    }, [requested]),
  );

  const accounts = useLocal(
    () => overlayAccounts(me, readCache<LinkedAccount[]>(me, 'accounts') ?? [], getPending(me)),
    me,
  );
  const account = (p: Provider) => accounts.find((a) => a.provider === p);
  const playing = profile.current_game_id ? gameById.get(profile.current_game_id) : null;

  /** Guarda en el teléfono (se ve al instante) y sube cuando haya conexión */
  function change(field: string, value: string) {
    setPending(me, field, value);
    refreshProfile().then(refresh);
  }
  const simple = (field: string) => async (value: string) => {
    change(field, value);
    return null;
  };

  // Si se deja vacía, vuelve la frase por defecto
  const defaultBio = lang === 'en' && profile.bio === DEFAULT_BIO;
  const bio = useAutoSave(defaultBio ? '' : profile.bio, async (value) => simple('bio')(value.trim() ? value : DEFAULT_BIO));

  const avatar = useAutoSave(`${profile.avatar_icon}|${profile.avatar_color}`, async (value) => {
    const [icon, color] = value.split('|');
    if (icon !== profile.avatar_icon) setPending(me, 'avatar_icon', icon);
    if (color !== profile.avatar_color) setPending(me, 'avatar_color', color);
    refreshProfile();
    return null;
  });
  const [icon, color] = avatar.value.split('|');

  const steamName = account('steam')?.external_name ?? '';
  const xboxName = account('xbox')?.external_name ?? '';
  const psnName = account('psn')?.external_name ?? '';
  const steam = useAutoSave(steamName, async (v) => (v.trim() === steamName ? null : simple('steam')(v.trim())));
  const xbox = useAutoSave(xboxName, async (v) => (v.trim() === xboxName ? null : simple('xbox')(v.trim())));
  const psn = useAutoSave(psnName, async (v) => (v.trim() === psnName ? null : simple('psn')(v.trim())));

  const platform = useAutoSave(profile.platform ?? '', simple('platform'));
  const country = useAutoSave(profile.country ?? '', simple('country'));
  const primary = useAutoSave(profile.lang_primary ?? '', async (value) => {
    change('lang_primary', value);
    if (value && value === profile.lang_secondary) change('lang_secondary', '');
    return null;
  });
  const secondary = useAutoSave(profile.lang_secondary ?? '', simple('lang_secondary'));
  const pickers = { country, lang_primary: primary, lang_secondary: secondary };
  const visible = useAutoSave(String(profile.show_online ?? true), simple('show_online'));
  const isVisible = visible.value === 'true';

  async function confirmSignOut() {
    const waiting = countPending(me);
    const accepted = await showDialog({
      title: tr('¿Cerrar sesión?'),
      message: waiting
        ? tr('Tiene cambios sin subir ({n}). Se conservarán y se subirán cuando vuelva a entrar.', { n: waiting })
        : tr('Tendrá que escribir su correo y contraseña para volver a entrar.'),
      confirmText: tr('Aceptar'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: LogOut,
    });
    if (accepted) await signOut();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: touring ? height : tabSpace }}
        // en Publicaciones, al acercarse al final se piden las siguientes
        scrollEventThrottle={200}
        onScroll={({ nativeEvent: { layoutMeasurement, contentOffset, contentSize } }) => {
          checkVideos();
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 700) wall.loadMore();
        }}
        onContentSizeChange={checkVideos}>
        <View onLayout={(e) => { above.current = e.nativeEvent.layout.height; }}>
          {/* la recompensa diaria vivía en Inicio, que ahora es el muro */}
          <DailyReward />
          <View className="items-center gap-2 pt-5">
            <Pressy label={tr('Cambiar avatar y color')} onPress={() => setAvatarOpen(true)}>
              <Avatar icon={icon} color={color} size={112} online player={profile} crown="left" />
              <View className="absolute -bottom-1 -right-1 h-10 w-10 items-center justify-center rounded-full border-4 border-night bg-cyan-500">
                <Pencil size={15} color="#fff" />
              </View>
            </Pressy>
            <View className="flex-row items-center gap-2 px-6">
              <Text className="shrink text-2xl font-black text-white" numberOfLines={1}>{profile.alias}</Text>
              {/* el alias es único: con él basta para que te encuentren */}
              <CopyButton text={profile.alias} label={tr('Copiar tu alias')} />
              <PlatformBadge platform={platform.value} size={24} />
            </View>
            <Text className="text-xs text-slate-400">{session!.user.email}</Text>
          </View>

          {playing && (
            <View className="mx-5 mt-4 gap-3 rounded-2xl bg-cyan-500/10 p-4">
              <Pressy label={playing.title} onPress={() => router.push(`/game/${playing.id}`)}>
                <Text className="text-center text-cyan-200">{tr('Jugando a')} <Text className="font-bold">{playing.title}</Text></Text>
              </Pressy>
              <Button title={tr('Dejar de jugar')} icon={Power} variant="ghost" onPress={() => change('playing', '')} />
            </View>
          )}
        </View>

        <View className="mt-5">
          <Segmented options={TABS} value={tab} onChange={setTab} tour="profile" />
        </View>

        <Animated.View key={tab} entering={FadeInRight.duration(220)}>
          {tab === 'Información' && (
            <>
              <Section title={tr('Tu alias')} />
              <AliasEditor profile={profile} />

              <Section title={tr('Plataforma principal')} />
              <View className="gap-2 px-5">
                <PlatformPicker value={platform.value} onChange={platform.change} />
              </View>

              <Section title={tr('Sobre ti')} />
              <View className="gap-2 px-5">
                <Field icon={Gamepad2} placeholder={defaultBio ? tr('Estoy en Players!') : tr('Una frase corta')} value={bio.value} onChangeText={bio.change}
                  maxLength={160} autoCapitalize="sentences" autoCorrect />
              </View>

              <Section title={tr('País e idiomas')} />
              <View className="gap-2 px-5">
                <Selector label={tr('País')} placeholder={tr('Elige tu país')} onPress={() => setPicker('country')}
                  value={countryName(country.value)}
                  icon={country.value ? <Text className="text-xl">{flag(country.value)}</Text> : <Globe size={18} color="#64748b" />} />
                <Selector label={tr('Idioma principal')} placeholder={tr('Elige un idioma')} onPress={() => setPicker('lang_primary')}
                  value={languageName(primary.value)} icon={<Languages size={18} color="#64748b" />} />
                <Selector label={tr('Idioma secundario')} placeholder={tr('Opcional')} onPress={() => setPicker('lang_secondary')}
                  value={languageName(secondary.value)} icon={<Languages size={18} color="#64748b" />} />
              </View>

              <Section title={tr('Cuentas enlazadas')} />
              <PlatformCard name="Steam" onHelp={() => setHelp('steam')}>
                <Field icon={Gamepad2} placeholder={tr('Código de amigo o enlace')} value={steam.value}
                  onChangeText={(v) => steam.change(cleanSteam(v))} maxLength={200}
                  right={<CopyAccount provider="steam" name="Steam" value={steam.value} />} />
                {!!steam.value.trim() && !steamPath(steam.value) && (
                  <Text className="text-xs leading-4 text-amber-200">
                    {tr('Con solo el nombre, tus amigos tendrán que buscarte. Pon tu código de amigo para que entren directo a tu perfil.')}
                  </Text>
                )}
              </PlatformCard>
              <PlatformCard name="Xbox / Microsoft" onHelp={() => setHelp('xbox')}>
                <Field icon={Gamepad2} placeholder={tr('Tu gamertag')} value={xbox.value} onChangeText={xbox.change} maxLength={64}
                  right={<CopyAccount provider="xbox" name="Xbox" value={xbox.value} />} />
              </PlatformCard>
              <PlatformCard name="PlayStation" onHelp={() => setHelp('psn')}>
                <Field icon={Gamepad2} placeholder={tr('Tu Online ID de PSN')} value={psn.value} onChangeText={psn.change} maxLength={64}
                  right={<CopyAccount provider="psn" name="PlayStation" value={psn.value} />} />
              </PlatformCard>
              <Text className="mx-6 text-xs text-slate-500">
                {tr('Estas cuentas no importan amigos. Quien visite tu perfil podrá verlas y abrirlas para añadirte allí.')}
              </Text>

              <Section title={tr('Preferencias')} />
              <View className="mx-5 flex-row items-center gap-3 rounded-2xl bg-white/5 p-4">
                {vibration ? <Vibrate size={22} color="#22d3ee" /> : <VibrateOff size={22} color="#64748b" />}
                <View className="flex-1">
                  <Text className="text-base font-bold text-white">{tr('Vibración')}</Text>
                  <Text className="text-xs leading-4 text-slate-400">
                    {vibration ? tr('El teléfono vibra al tocar la app.') : tr('La app no vibra al tocarla.')}
                  </Text>
                </View>
                <Switch accessibilityLabel={tr('Vibración')} value={vibration}
                  trackColor={{ true: '#0891b2', false: '#334155' }} thumbColor="#fff"
                  onValueChange={(next) => {
                    saveVibration(next);
                    setVibration(next);
                    tap(); // al activarla se nota en el momento
                  }} />
              </View>
            </>
          )}

          {tab === 'Publicaciones' && <PostList wall={wall} mine online />}

          {tab === 'Suscripción' && (
            <>
              <Section title={tr('Tu suscripción')} />
              <Subscription profile={profile} />
            </>
          )}

          {tab === 'Afiliados' && <Affiliates profile={profile} />}

          {tab === 'Seguridad' && (
            <>
              <Section title={tr('Privacidad')} />
              <View className="gap-2 px-5">
                <View className="flex-row items-center gap-3 rounded-2xl bg-white/5 p-4">
                  {isVisible ? <Eye size={22} color="#34d399" /> : <EyeOff size={22} color="#64748b" />}
                  <View className="flex-1">
                    <Text className="text-base font-bold text-white">{tr('Mostrar en línea')}</Text>
                    <Text className="text-xs leading-4 text-slate-400">
                      {isVisible
                        ? tr('Los demás ven cuándo estás conectado y a qué juegas.')
                        : tr('Apareces desconectado y nadie ve a qué juegas.')}
                    </Text>
                  </View>
                  <Switch accessibilityLabel={tr('Mostrar en línea')} value={isVisible}
                    trackColor={{ true: '#0891b2', false: '#334155' }} thumbColor="#fff"
                    onValueChange={(next) => { tap(); visible.change(String(next)); }} />
                </View>
              </View>

              <Section title={tr('Verificación en dos pasos')} />
              <TwoFactor email={session!.user.email ?? ''} />

              <Section title={tr('Cambiar contraseña')} />
              <ChangePassword email={session!.user.email ?? ''} />

              <Section title={tr('Usuarios bloqueados')} />
              <BlockedUsers />

              <Section title={tr('Tu cuenta')} />
              <View className="gap-2 px-5">
                <ActionRow icon={LogOut} title={tr('Cerrar sesión')} onPress={confirmSignOut}
                  subtitle={tr('Tu cuenta solo puede estar abierta en un dispositivo a la vez: si entras en otro, este se cierra.')} />
                <TermsLink />
                <PrivacyLink />
                <DeleteAccount />
              </View>
            </>
          )}
        </Animated.View>

        {tab !== 'Publicaciones' && <FeedbackButton />}
      </ScrollView>

      <Sheet visible={avatarOpen} title={tr('Tu avatar')} onClose={() => setAvatarOpen(false)}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}
          contentContainerStyle={{ alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
          <Avatar icon={icon} color={color} size={96} online player={profile} />
          {[true, false].map((premium) => (
            <View key={String(premium)} className="items-center gap-2">
              <Text className={`text-xs font-bold uppercase tracking-widest ${premium ? 'text-amber-300' : 'text-slate-400'}`}>
                {premium ? 'PRO Player' : tr('Básicos')}
              </Text>
              <View className="flex-row flex-wrap justify-center gap-1.5">
                {avatarList.filter((a) => a.premium === premium).map(({ key, name }) => {
                  const locked = premium && !pro;
                  return (
                    <Pressy key={key} label={locked ? tr('Avatar {name}, solo PRO', { name }) : tr('Avatar {name}', { name })}
                      onPress={() => {
                        if (!locked) return avatar.change(`${key}|${color}`);
                        setAvatarOpen(false);
                        setTab('Suscripción');
                      }}>
                      <View className={`rounded-full border-2 p-0.5 ${avatarKey(icon) === key && !locked ? 'border-cyan-300' : 'border-transparent'}`}>
                        <View className={locked ? 'opacity-40' : ''}>
                          <Avatar icon={key} color={color} size={54} />
                        </View>
                        {locked && (
                          <View className="absolute bottom-0 right-0 h-6 w-6 items-center justify-center rounded-full bg-black/80">
                            <Lock size={13} color="#fbbf24" />
                          </View>
                        )}
                      </View>
                    </Pressy>
                  );
                })}
              </View>
            </View>
          ))}
          <View className="flex-row flex-wrap justify-center gap-2">
            {avatarColors.map((c) => (
              <Pressy key={c} label={`Color ${c}`} onPress={() => avatar.change(`${icon}|${c}`)}>
                <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: c }}>
                  {color === c && <Check color="#fff" size={18} />}
                </View>
              </Pressy>
            ))}
          </View>
        </ScrollView>
      </Sheet>

      <PickerSheet
        visible={!!picker}
        title={picker === 'country' ? tr('País') : picker === 'lang_primary' ? tr('Idioma principal') : tr('Idioma secundario')}
        options={picker === 'country'
          ? COUNTRIES
          : LANGUAGES.filter((l) => picker !== 'lang_secondary' || l.code !== primary.value)}
        flags={picker === 'country'}
        noneLabel={tr('Sin indicar')}
        selected={picker ? pickers[picker].value : ''}
        onSelect={(code) => picker && pickers[picker].change(code)}
        onClose={() => setPicker(null)}
      />
      <PlatformHelp provider={help} onClose={() => setHelp(null)} />
    </KeyboardAvoidingView>
  );
}

export default function Profile() {
  const { profile } = useAuth();
  return (
    <TabScene name="profile">
      <Background tint={`${profile?.avatar_color ?? '#1b1f4b'}66`}>
        <Header title={tr('Mi perfil')} right={profile ? <GpChip points={profile.gp ?? 0} /> : null} />
        {profile ? <ProfileForm profile={profile} /> : <ProfileSkeleton />}
      </Background>
    </TabScene>
  );
}
