import { AtSign, Lock, Mail, UserPlus, Users } from 'lucide-react-native';
import { useState } from 'react';

import { AuthScreen } from '@/components/AuthScreen';
import { AvailabilityNote } from '@/components/AvailabilityNote';
import { PlatformPicker } from '@/components/platforms';
import { PrivacyCheck } from '@/components/PrivacyLink';
import { Text } from '@/components/Text';
import { Button, ErrorNote, Field, PasswordField, TextLink } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useAvailability } from '@/hooks/useAvailability';
import { ALIAS, ALIAS_RULE, cleanAlias } from '@/lib/alias';
import { rememberCredentials } from '@/lib/authStep';
import { AFFILIATE_NOT_FOUND, ALIAS_TAKEN, EMAIL_TAKEN, friendlyError } from '@/lib/errors';
import { RESEND_WAIT, checkAvailability, registerAccount } from '@/lib/security';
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
  const [emailTaken, setEmailTaken] = useState(false);
  const [affiliate, setAffiliate] = useState('');
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mail = email.trim().toLowerCase();
  // Al salir del campo con el formato correcto, el servidor dice si el alias y el correo están libres
  const aliasCheck = useAvailability(alias, ALIAS.test(alias), async (v) => (await checkAvailability({ alias: v })).alias);
  const emailCheck = useAvailability(mail, EMAIL.test(mail), async (v) => (await checkAvailability({ email: v })).email);

  /** El afiliado tiene que ser otro jugador que ya exista: un alias libre no es de nadie */
  async function affiliateExists() {
    if (!ALIAS.test(affiliate) || affiliate.toLowerCase() === alias.toLowerCase()) return false;
    const free = (await checkAvailability({ alias: affiliate })).alias;
    if (free === undefined) throw new Error('server');
    return !free;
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
      else if (code === 'email_taken') setEmailTaken(true);
      else if (code === 'affiliate_not_found') setMissing(true);
      else setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  // Solo se puede registrar con todo lleno y el alias y el correo comprobados como libres
  const ready = aliasCheck.status === 'available' && emailCheck.status === 'available'
    && !taken && !emailTaken && !missing && password.length >= 8 && !!platform && accepted;

  return (
    <AuthScreen title={tr('Crea tu jugador')}>
      <Field manual icon={AtSign} placeholder={tr('Alias: letras, números, _ y .')} maxLength={20} value={alias}
        error={taken || aliasCheck.status === 'taken' ? ALIAS_TAKEN : undefined}
        valid={aliasCheck.status === 'available'} onBlur={aliasCheck.onBlur}
        onChangeText={(v) => { setAlias(cleanAlias(v)); setTaken(false); }} />
      <AvailabilityNote availability={aliasCheck} checking={tr('Validando disponibilidad del alias…')}
        available={tr('Su alias está disponible.')} />
      <Field icon={Mail} placeholder={tr('Correo electrónico')} keyboardType="email-address"
        error={emailTaken || emailCheck.status === 'taken' ? EMAIL_TAKEN : undefined}
        valid={emailCheck.status === 'available'} onBlur={emailCheck.onBlur}
        manual value={email} onChangeText={(v) => { setEmail(v); setEmailTaken(false); }} />
      <AvailabilityNote availability={emailCheck} checking={tr('Validando disponibilidad del correo electrónico…')}
        available={tr('Su correo está disponible.')} />
      <Text className="text-center text-xs text-slate-500">
        {tr('Te enviaremos un código por correo para verificar tu cuenta.')}
      </Text>
      <PasswordField icon={Lock} placeholder={tr('Contraseña (mínimo 8)')} manual
        value={password} onChangeText={setPassword} />
      <Field manual icon={Users} placeholder={tr('Alias de tu afiliado (opcional)')} maxLength={20} value={affiliate}
        error={missing ? AFFILIATE_NOT_FOUND : undefined}
        onChangeText={(v) => { setAffiliate(cleanAlias(v)); setMissing(false); }}
        onEndEditing={() => { if (affiliate) affiliateExists().then((ok) => setMissing(!ok)).catch(() => {}); }} />
      <Text className="text-center text-xs text-slate-500">
        {tr('Si alguien te invitó, escribe su alias. Cuando lo confirme desde su perfil, los dos ganáis GP.')}
      </Text>
      <Text className="text-center text-sm text-slate-300">{tr('¿Dónde juegas principalmente?')}</Text>
      <PlatformPicker value={platform} onChange={setPlatform} />
      <ErrorNote message={error} />
      <PrivacyCheck checked={accepted} onChange={(value) => { setAccepted(value); setError(null); }} />
      <Button title={tr('Registrarme')} icon={UserPlus} onPress={submit} loading={loading} disabled={!ready} />
      <TextLink href="/login">
        <Text className="text-slate-400">{tr('¿Ya tienes cuenta?')} <Text className="font-bold text-cyan-300">{tr('Entra')}</Text></Text>
      </TextLink>
    </AuthScreen>
  );
}
