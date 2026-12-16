import { AtSign, Lock, Mail, UserPlus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthScreen } from '@/components/AuthScreen';
import { PlatformPicker } from '@/components/platforms';
import { PrivacyCheck } from '@/components/PrivacyLink';
import { Button, ErrorNote, Field, TextLink } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { ALIAS, ALIAS_RULE, cleanAlias } from '@/lib/alias';
import { rememberCredentials } from '@/lib/authStep';
import { AFFILIATE_NOT_FOUND, ALIAS_TAKEN, friendlyError } from '@/lib/errors';
import { RESEND_WAIT, registerAccount } from '@/lib/security';
import { supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';

const EMAIL = /^\S+@\S+\.\S+$/;

export default function Register() {
  const { setStep } = useAuth();
  const [alias, setAlias] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [platform, setPlatform] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [taken, setTaken] = useState(false);
  const [affiliate, setAffiliate] = useState('');
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function isAvailable(name = alias) {
    const { data, error } = await supabase.rpc('alias_available', { p_alias: name });
    if (error) throw error;
    return data as boolean;
  }

  /** El afiliado tiene que ser otro jugador que ya exista: un alias libre no es de nadie */
  async function affiliateExists() {
    if (!ALIAS.test(affiliate) || affiliate.toLowerCase() === alias.toLowerCase()) return false;
    return !(await isAvailable(affiliate));
  }

  async function submit() {
    setError(null);
    if (!ALIAS.test(alias)) return setError(ALIAS_RULE);
    if (!EMAIL.test(email.trim())) return setError(tr('Escribe un correo válido.'));
    if (password.length < 8) return setError(tr('La contraseña necesita al menos 8 caracteres.'));
    if (!platform) return setError(tr('Elige la plataforma en la que más juegas.'));
    if (!accepted) return setError(tr('Acepta los términos de uso y la política de privacidad para continuar.'));

    setLoading(true);
    try {
      if (!(await isAvailable())) {
        setTaken(true);
        return;
      }
      if (affiliate && !(await affiliateExists())) {
        setMissing(true);
        return;
      }
      const address = email.trim().toLowerCase();
      // El servidor crea la cuenta sin verificar y envía el código por correo
      const reply = await registerAccount({ email: address, password, alias, platform, affiliate });
      // La contraseña solo se recuerda en memoria, para entrar directo al verificar
      rememberCredentials(address, password);
      // El paso queda guardado: si cierra la app, al volver sigue en la pantalla del código
      setStep({ kind: 'verify_email', email: address, resendAt: Date.now() + (reply.retry_after ?? RESEND_WAIT) * 1000 });
    } catch (e) {
      const { code } = e as { code?: string };
      if (code === 'alias_taken') setTaken(true);
      else if (code === 'affiliate_not_found') setMissing(true);
      else setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen title={tr('Crea tu jugador')}>
      <Field icon={AtSign} placeholder={tr('Alias: letras, números, _ y .')} maxLength={20} value={alias}
        error={taken ? ALIAS_TAKEN : undefined}
        onChangeText={(v) => { setAlias(cleanAlias(v)); setTaken(false); }}
        onEndEditing={() => { if (ALIAS.test(alias)) isAvailable().then((ok) => setTaken(!ok)).catch(() => {}); }} />
      <Field icon={Mail} placeholder={tr('Correo electrónico')} keyboardType="email-address"
        autoComplete="email" value={email} onChangeText={setEmail} />
      <Field icon={Lock} placeholder={tr('Contraseña (mínimo 8)')} secureTextEntry autoComplete="new-password"
        value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      <Text className="text-center text-sm text-slate-300">{tr('¿Dónde juegas principalmente?')}</Text>
      <PlatformPicker value={platform} onChange={setPlatform} />
      <Field icon={Users} placeholder={tr('Alias de tu afiliado (opcional)')} maxLength={20} value={affiliate}
        error={missing ? AFFILIATE_NOT_FOUND : undefined}
        onChangeText={(v) => { setAffiliate(cleanAlias(v)); setMissing(false); }}
        onEndEditing={() => { if (affiliate) affiliateExists().then((ok) => setMissing(!ok)).catch(() => {}); }} />
      <Text className="text-center text-xs text-slate-500">
        {tr('Si alguien te invitó, escribe su alias. Cuando lo confirme desde su perfil, los dos ganáis GP.')}
      </Text>
      <ErrorNote message={error} />
      <Text className="text-center text-xs text-slate-500">
        {tr('Te enviaremos un código por correo para verificar tu cuenta.')}
      </Text>
      <PrivacyCheck checked={accepted} onChange={(value) => { setAccepted(value); setError(null); }} />
      <Button title={tr('Registrarme')} icon={UserPlus} onPress={submit} loading={loading} />
      <TextLink href="/login">
        <Text className="text-slate-400">{tr('¿Ya tienes cuenta?')} <Text className="font-bold text-cyan-300">{tr('Entra')}</Text></Text>
      </TextLink>
    </AuthScreen>
  );
}
