// Ajustes > Información: alias, plataforma, país e idiomas, las cuentas de otras plataformas y la vibración
import { ChevronDown, CircleHelp, Gamepad2, Globe, Languages, Vibrate, VibrateOff } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Switch, View } from 'react-native';

import { AliasEditor } from '@/components/AliasEditor';
import { CopyButton } from '@/components/CopyButton';
import { PlatformHelp } from '@/components/PlatformHelp';
import { PlatformPicker } from '@/components/platforms';
import { SettingsScreen } from '@/components/SettingsScreen';
import { PickerSheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Field, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useAutoSave } from '@/hooks/useAutoSave';
import { useLocal } from '@/hooks/useLocal';
import { accountView, cleanSteam, steamPath } from '@/lib/accounts';
import { readVibration, saveVibration, tap } from '@/lib/haptics';
import { lang, tr } from '@/lib/i18n';
import { getPending, readCache, setPending } from '@/lib/local';
import { overlayAccounts } from '@/lib/overlay';
import { COUNTRIES, LANGUAGES, countryName, flag, languageName } from '@/lib/places';
import type { LinkedAccount, Player, Provider } from '@/lib/types';

const DEFAULT_BIO = 'Estoy en Players!'; // igual que en db.sql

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

function InfoForm({ profile }: { profile: Player }) {
  const { session, refreshProfile } = useAuth();
  const { refresh } = useAppData();
  const me = session!.user.id;
  const [picker, setPicker] = useState<Picker | null>(null);
  const [help, setHelp] = useState<Provider | null>(null);
  const [vibration, setVibration] = useState(readVibration);

  const accounts = useLocal(
    () => overlayAccounts(me, readCache<LinkedAccount[]>(me, 'accounts') ?? [], getPending(me)),
    me,
  );
  const account = (p: Provider) => accounts.find((a) => a.provider === p);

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

  return (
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
    </>
  );
}

export default function InfoScreen() {
  return <SettingsScreen title={tr('Información')}>{(profile) => <InfoForm profile={profile} />}</SettingsScreen>;
}
