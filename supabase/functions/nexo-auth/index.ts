// Edge Function de Supabase (Deno). Códigos de acceso por correo con Resend:
//   register   crea la cuenta (sin confirmar) y envía el código para verificar el correo
//   send       envía un código: verify · reset · login · enable_2fa · disable_2fa
//   verify     comprueba el código y aplica lo que corresponda
//   notify_password_changed   avisa por correo de que la contraseña ha cambiado
//
// La clave de Resend y la service_role solo existen aquí: la app no las tiene.
// Despliegue y variables: ver README.md > "Seguridad de la cuenta".
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const FROM = Deno.env.get('RESEND_FROM') ?? 'Players <onboarding@resend.dev>';
const PEPPER = Deno.env.get('CODE_PEPPER') ?? '';
const CODE_TTL = 10 * 60; // segundos de vida de un código

// Límites. Se cuentan en la tabla rate_limits y cada intento de correo queda en email_requests.
const LIMITS = {
  ip: { max: 20, window: 3600 }, // envíos por IP y hora
  register: { max: 5, window: 3600 }, // cuentas nuevas por IP y hora
  email: { max: 5, window: 3600 }, // envíos del mismo tipo al mismo correo por hora
  cooldown: { max: 1, window: 60 }, // espera entre un envío y el siguiente
  daily: { max: Number(Deno.env.get('RESEND_DAILY_LIMIT') ?? 100), window: 86400 }, // tope global (plan gratuito de Resend: 100 al día)
  verifyIp: { max: 30, window: 900 }, // comprobaciones de código por IP cada 15 min
  verifyAccount: { max: 10, window: 900 }, // ...y por cuenta
  availIp: { max: 30, window: 600 }, // comprobaciones de alias o correo libres por IP cada 10 min
  availEmail: { max: 10, window: 600 }, // ...y las de correo, más estrictas: dicen si un correo ya tiene cuenta
};

type Purpose = 'verify' | 'reset' | 'login' | 'enable_2fa' | 'disable_2fa';
type Mail = Purpose | 'password_changed';
const PUBLIC_PURPOSES: Purpose[] = ['verify', 'reset'];
const SIGNED_PURPOSES: Purpose[] = ['login', 'enable_2fa', 'disable_2fa'];

const EMAIL = /^\S+@\S+\.\S+$/;
const ALIAS = /^[A-Za-z0-9_.]{3,20}$/;
const PLATFORMS = ['pc', 'playstation', 'xbox', 'switch', 'mobile'];

const admin: SupabaseClient = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Reply = { ok: boolean; error?: string; retry_after?: number; [key: string]: unknown };
const reply = (body: Reply) =>
  new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (error: string, extra: Partial<Reply> = {}) => reply({ ok: false, error, ...extra });

// ---------- utilidades ----------

const clientIp = (req: Request) =>
  req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const hashCode = (userId: string, purpose: Purpose, code: string) =>
  sha256(`${PEPPER}:${userId}:${purpose}:${code}`);

function newCode() {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return String(n % 1_000_000).padStart(6, '0');
}

/** Cuenta una petición. null = puede seguir; si no, los segundos que debe esperar */
async function hit(key: string, rule: { max: number; window: number }) {
  const { data, error } = await admin.rpc('hit_rate_limit', {
    p_key: key, p_max: rule.max, p_window_seconds: rule.window,
  });
  if (error) throw error;
  const result = data as { allowed: boolean; retry_after: number };
  return result.allowed ? null : Math.max(1, result.retry_after);
}

async function logMail(row: {
  user_id?: string | null; email: string; purpose: Mail; ip: string;
  outcome: 'sent' | 'rate_limited' | 'failed' | 'ignored'; detail?: string;
}) {
  const { error } = await admin.from('email_requests').insert({ ...row, detail: row.detail?.slice(0, 300) });
  if (error) console.error('email_requests:', error.message);
}

type Caller = { id: string; email: string; sessionId: string };

/** El jugador que llama, a partir de su sesión. null si no hay sesión válida */
async function caller(req: Request): Promise<Caller | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const payload = token.split('.')[1];
  if (!payload) return null; // la clave publicable no es una sesión
  let sessionId = '';
  try {
    sessionId = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? '';
  } catch {
    return null;
  }
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user?.email || !sessionId) return null;
  return { id: data.user.id, email: data.user.email, sessionId };
}

/** 'active' = sesión en uso · 'pending' = espera su código · 'other' = ninguna de las dos */
async function sessionState(userId: string, sessionId: string) {
  const { data } = await admin.from('device_sessions').select('session_id,pending_session_id').eq('user_id', userId).maybeSingle();
  if (!data) return 'active';
  if (data.session_id === sessionId) return 'active';
  if (data.pending_session_id === sessionId) return 'pending';
  return 'other';
}

async function twoFactorOn(userId: string) {
  const { data } = await admin.from('profiles').select('two_factor_enabled').eq('id', userId).maybeSingle();
  return !!data?.two_factor_enabled;
}

// ---------- correos ----------

type Lang = 'es' | 'en';

const MAIL = {
  es: {
    subjects: {
      verify: 'Verifica tu correo en Players',
      reset: 'Código para cambiar tu contraseña',
      login: 'Tu código de acceso a Players',
      enable_2fa: 'Activa la verificación en dos pasos',
      disable_2fa: 'Desactiva la verificación en dos pasos',
      password_changed: 'Tu contraseña de Players ha cambiado',
    },
    intro: {
      verify: 'Bienvenido a Players. Escribe este código en la app para verificar tu correo y empezar a jugar.',
      reset: 'Has pedido cambiar tu contraseña. Escribe este código en la app para elegir una nueva.',
      login: 'Alguien ha iniciado sesión en tu cuenta. Escribe este código en la app para confirmar que eres tú.',
      enable_2fa: 'Escribe este código en la app para activar la verificación en dos pasos.',
      disable_2fa: 'Escribe este código en la app para desactivar la verificación en dos pasos.',
      password_changed: '',
    },
    expires: (minutes: number) => `El código caduca en ${minutes} minutos y solo sirve una vez.`,
    ignore: 'Si no has sido tú, ignora este correo: nadie podrá entrar sin el código',
    changePassword: '. Te recomendamos cambiar tu contraseña',
    changed: 'La contraseña de tu cuenta se ha cambiado hace un momento y se han cerrado todas las sesiones abiertas.',
    recover: 'Si no has sido tú, usa «¿Olvidaste tu contraseña?» en la app para recuperar tu cuenta cuanto antes.',
    footer: 'Este mensaje se envió automáticamente: no respondas a este correo.',
    yourCode: 'Tu código',
    textExpires: (minutes: number) => `Caduca en ${minutes} minutos. Si no has sido tú, ignora este correo.`,
    textChanged: 'La contraseña de tu cuenta de Players se ha cambiado y se han cerrado todas las sesiones. Si no has sido tú, recupera tu cuenta desde la app.',
  },
  en: {
    subjects: {
      verify: 'Verify your email for Players',
      reset: 'Code to change your password',
      login: 'Your Players sign-in code',
      enable_2fa: 'Turn on two-step verification',
      disable_2fa: 'Turn off two-step verification',
      password_changed: 'Your Players password has changed',
    },
    intro: {
      verify: 'Welcome to Players. Enter this code in the app to verify your email and start playing.',
      reset: 'You asked to change your password. Enter this code in the app to choose a new one.',
      login: 'Someone signed in to your account. Enter this code in the app to confirm it was you.',
      enable_2fa: 'Enter this code in the app to turn on two-step verification.',
      disable_2fa: 'Enter this code in the app to turn off two-step verification.',
      password_changed: '',
    },
    expires: (minutes: number) => `The code expires in ${minutes} minutes and can only be used once.`,
    ignore: "If this wasn't you, ignore this email: nobody can get in without the code",
    changePassword: '. We recommend changing your password',
    changed: 'Your account password was just changed and all open sessions have been closed.',
    recover: "If this wasn't you, use “Forgot your password?” in the app to recover your account as soon as possible.",
    footer: 'This message was sent automatically: please do not reply.',
    yourCode: 'Your code',
    textExpires: (minutes: number) => `It expires in ${minutes} minutes. If this wasn't you, ignore this email.`,
    textChanged: "Your Players account password was changed and all sessions were closed. If this wasn't you, recover your account from the app.",
  },
};

function render(lang: Lang, kind: Mail, code?: string) {
  const t = MAIL[lang];
  const minutes = CODE_TTL / 60;
  const body = code
    ? `<p style="margin:0 0 20px;color:#cbd5e1;font-size:15px;line-height:24px">${t.intro[kind]}</p>
       <div style="margin:0 0 20px;padding:18px 0;border-radius:16px;background:#111633;border:1px solid #2a3070;text-align:center;font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;font-family:'Courier New',monospace">${code}</div>
       <p style="margin:0 0 8px;color:#94a3b8;font-size:13px;line-height:20px">${t.expires(minutes)}</p>
       <p style="margin:0;color:#94a3b8;font-size:13px;line-height:20px">${t.ignore}${kind === 'login' ? t.changePassword : ''}.</p>`
    : `<p style="margin:0 0 12px;color:#cbd5e1;font-size:15px;line-height:24px">${t.changed}</p>
       <p style="margin:0;color:#94a3b8;font-size:13px;line-height:20px">${t.recover}</p>`;

  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;padding:24px 12px;background:#05060f;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:460px" cellpadding="0" cellspacing="0">
      <tr><td align="center" style="padding:8px 0 20px;font-size:22px;font-weight:900;letter-spacing:4px;color:#22d3ee">PLAYERS</td></tr>
      <tr><td style="padding:28px;border-radius:24px;background:#0b0e24;border:1px solid #1e2350">
        <h1 style="margin:0 0 14px;font-size:21px;line-height:28px;color:#ffffff">${t.subjects[kind]}</h1>
        ${body}
      </td></tr>
      <tr><td align="center" style="padding:18px 0 0;color:#64748b;font-size:12px">${t.footer}</td></tr>
    </table>
  </td></tr></table></body></html>`;

  const text = code ? `${t.intro[kind]}\n\n${t.yourCode}: ${code}\n\n${t.textExpires(minutes)}` : t.textChanged;
  return { subject: t.subjects[kind], html, text };
}

/**
 * Aplica los límites, guarda el código (solo su huella) y envía el correo.
 * Cada intento queda registrado en email_requests, salga o no.
 */
async function deliver(opts: {
  kind: Mail; email: string; lang: Lang;
  /** null = no hay a quién enviar (cuenta inexistente o en otro estado): se cuenta y registra igual, pero no sale nada */
  userId: string | null; ip: string;
}): Promise<{ ok: true } | { ok: false; error: 'rate_limited' | 'send_failed' | 'server'; retry_after?: number }> {
  const { kind, email, userId, ip, lang } = opts;
  const address = email.toLowerCase();
  const withCode = kind !== 'password_changed';

  const buckets: [string, { max: number; window: number }][] = [
    [`mail-ip:${ip}`, LIMITS.ip],
    [`mail-email:${kind}:${address}`, kind === 'password_changed' ? { max: 3, window: 3600 } : LIMITS.email],
    ...(withCode ? [[`mail-cooldown:${kind}:${address}`, LIMITS.cooldown] as [string, typeof LIMITS.cooldown]] : []),
    ['mail-day', LIMITS.daily],
  ];
  for (const [key, rule] of buckets) {
    const wait = await hit(key, rule);
    if (wait) {
      await logMail({ user_id: userId, email: address, purpose: kind, ip, outcome: 'rate_limited', detail: key.split(':')[0] });
      return { ok: false, error: 'rate_limited', retry_after: wait };
    }
  }

  if (!userId) {
    await logMail({ email: address, purpose: kind, ip, outcome: 'ignored' });
    return { ok: true };
  }

  let code: string | undefined;
  if (withCode) {
    code = newCode();
    const { error } = await admin.rpc('store_access_token', {
      p_user: userId, p_purpose: kind, p_hash: await hashCode(userId, kind as Purpose, code), p_ttl_seconds: CODE_TTL,
    });
    if (error) {
      console.error('store_access_token:', error.message);
      await logMail({ user_id: userId, email: address, purpose: kind, ip, outcome: 'failed', detail: 'store_access_token' });
      return { ok: false, error: 'server' };
    }
  }

  try {
    const { subject, html, text } = render(lang, kind, code);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [address], subject, html, text }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error('resend:', String(e));
    await logMail({ user_id: userId, email: address, purpose: kind, ip, outcome: 'failed', detail: String(e) });
    return { ok: false, error: 'send_failed' };
  }

  await logMail({ user_id: userId, email: address, purpose: kind, ip, outcome: 'sent' });
  return { ok: true };
}

// ---------- acciones ----------

/** Idioma de la app que llama; las versiones que no lo envían están en español */
const langOf = (body: Record<string, unknown>): Lang => (body.lang === 'en' ? 'en' : 'es');

async function register(body: Record<string, unknown>, ip: string) {
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const alias = String(body.alias ?? '');
  const platform = String(body.platform ?? '');
  const affiliate = String(body.affiliate ?? '').trim(); // opcional: el alias de quien le invitó
  if (!EMAIL.test(email)) return fail('invalid_email');
  if (password.length < 8) return fail('weak_password');
  if (!ALIAS.test(alias)) return fail('invalid_alias');
  if (!PLATFORMS.includes(platform)) return fail('invalid_platform');
  // lista de palabras de blocked_words (db.sql): un alias ofensivo no entra
  const offensive = await admin.rpc('blocked_words_in', { p_text: alias });
  if (Array.isArray(offensive.data) && offensive.data.length) return fail('alias_not_allowed', { words: offensive.data });
  if (affiliate) {
    if (!ALIAS.test(affiliate) || affiliate.toLowerCase() === alias.toLowerCase()) return fail('affiliate_not_found');
    const found = await admin.from('profiles').select('id').ilike('alias', affiliate.replace(/_/g, '\\_')).maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) return fail('affiliate_not_found');
  }

  const wait = await hit(`register-ip:${ip}`, LIMITS.register);
  if (wait) {
    await logMail({ email, purpose: 'verify', ip, outcome: 'rate_limited', detail: 'register-ip' });
    return fail('rate_limited', { retry_after: wait });
  }

  // en ilike, `_` vale por cualquier letra: se escapa para comparar el alias tal cual
  const sameAlias = alias.replace(/_/g, '\\_');
  const taken = await admin.from('profiles').select('id').ilike('alias', sameAlias).maybeSingle();
  if (taken.data) return fail('alias_taken');

  const create = () => admin.auth.admin.createUser({
    email, password, email_confirm: false, user_metadata: { alias, platform, affiliate },
  });
  let { data, error } = await create();

  if (error && (error.code === 'email_exists' || /already|registered/i.test(error.message))) {
    const { data: found } = await admin.rpc('find_auth_user', { p_email: email });
    const existing = (found as { id: string; confirmed: boolean }[] | null)?.[0];
    if (!existing || existing.confirmed) return fail('email_taken');
    // Registro abandonado sin verificar: se sustituye por este (nunca llegó a usarse)
    await admin.auth.admin.deleteUser(existing.id);
    ({ data, error } = await create());
  }
  if (error || !data?.user) {
    console.error('createUser:', error?.message);
    // el alias lo puede ocupar otra persona justo en este instante
    const again = await admin.from('profiles').select('id').ilike('alias', sameAlias).maybeSingle();
    return fail(again.data ? 'alias_taken' : 'server');
  }

  const sent = await deliver({ kind: 'verify', email, userId: data.user.id, ip, lang: langOf(body) });
  // La cuenta ya existe: aunque el correo no salga, la app pasa a la pantalla del código y allí se reenvía
  return reply({ ok: true, sent: sent.ok, retry_after: (!sent.ok && sent.retry_after) || 60 });
}

async function send(req: Request, body: Record<string, unknown>, ip: string) {
  const purpose = String(body.purpose ?? '') as Purpose;

  if (PUBLIC_PURPOSES.includes(purpose)) {
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return fail('invalid_email');

    const { data: found } = await admin.rpc('find_auth_user', { p_email: email });
    const user = (found as { id: string; confirmed: boolean }[] | null)?.[0];
    const eligible = !!user && (purpose === 'verify' ? !user.confirmed : user.confirmed);
    // Existan o no, los límites se aplican igual y la respuesta es la misma: no se revela quién está registrado
    const result = await deliver({ kind: purpose, email, userId: eligible ? user!.id : null, ip, lang: langOf(body) });
    return result.ok ? reply({ ok: true, retry_after: 60 }) : fail(result.error, { retry_after: result.retry_after });
  }

  if (SIGNED_PURPOSES.includes(purpose)) {
    const me = await caller(req);
    if (!me) return fail('unauthorized');
    const state = await sessionState(me.id, me.sessionId);
    const enabled = await twoFactorOn(me.id);

    if (purpose === 'login' && state !== 'pending') return fail('forbidden');
    if (purpose !== 'login' && state !== 'active') return fail('forbidden');
    if (purpose === 'enable_2fa' && enabled) return fail('already_enabled');
    if (purpose === 'disable_2fa' && !enabled) return fail('not_enabled');

    const result = await deliver({ kind: purpose, email: me.email, userId: me.id, ip, lang: langOf(body) });
    return result.ok ? reply({ ok: true, retry_after: 60 }) : fail(result.error, { retry_after: result.retry_after });
  }

  return fail('invalid_request');
}

async function verify(req: Request, body: Record<string, unknown>, ip: string) {
  const purpose = String(body.purpose ?? '') as Purpose;
  const code = String(body.code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return fail('invalid_code');

  let userId = '';
  let me: Caller | null = null;
  let email = '';

  if (PUBLIC_PURPOSES.includes(purpose)) {
    email = String(body.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return fail('invalid_email');
    if (purpose === 'reset' && String(body.password ?? '').length < 8) return fail('weak_password');
  } else if (SIGNED_PURPOSES.includes(purpose)) {
    me = await caller(req);
    if (!me) return fail('unauthorized');
    userId = me.id;
  } else {
    return fail('invalid_request');
  }

  for (const [key, rule] of [
    [`verify-ip:${ip}`, LIMITS.verifyIp],
    [`verify:${purpose}:${userId || email}`, LIMITS.verifyAccount],
  ] as const) {
    const wait = await hit(key, rule);
    if (wait) return fail('rate_limited', { retry_after: wait });
  }

  if (!me) {
    const { data: found } = await admin.rpc('find_auth_user', { p_email: email });
    const user = (found as { id: string; confirmed: boolean }[] | null)?.[0];
    if (!user) return fail('invalid_code'); // igual que un código erróneo
    userId = user.id;
  } else {
    const state = await sessionState(me.id, me.sessionId);
    if (purpose === 'login' ? state !== 'pending' : state !== 'active') return fail('forbidden');
  }

  const { data: outcome, error } = await admin.rpc('consume_access_token', {
    p_user: userId, p_purpose: purpose, p_hash: await hashCode(userId, purpose, code),
  });
  if (error) {
    console.error('consume_access_token:', error.message);
    return fail('server');
  }
  if (outcome === 'expired') return fail('code_expired');
  if (outcome === 'locked') return fail('too_many_attempts');
  if (outcome !== 'ok') return fail('invalid_code');

  switch (purpose) {
    case 'verify': {
      const { error } = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
      if (error) return fail('server');
      break;
    }
    case 'reset': {
      const { error } = await admin.auth.admin.updateUserById(userId, { password: String(body.password) });
      if (error) return fail(error.code === 'weak_password' ? 'weak_password' : 'server');
      await admin.rpc('revoke_user_sessions', { p_user: userId });
      deliver({ kind: 'password_changed', email, userId, ip, lang: langOf(body) }).catch(() => {});
      break;
    }
    case 'login': {
      const { error } = await admin.rpc('activate_session', { p_user: userId, p_session: me!.sessionId });
      if (error) return fail('server');
      break;
    }
    case 'enable_2fa':
    case 'disable_2fa': {
      const { error } = await admin.from('profiles').update({ two_factor_enabled: purpose === 'enable_2fa' }).eq('id', userId);
      if (error) return fail('server');
      break;
    }
  }
  return reply({ ok: true });
}

/**
 * ¿Están libres este alias y este correo? La pantalla de registro lo pregunta mientras se escribe.
 * Va con límite por IP: cada comprobación cuenta, y las de correo tienen un tope propio.
 */
async function checkAvailability(body: Record<string, unknown>, ip: string) {
  const alias = String(body.alias ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!alias && !email) return fail('invalid_request');
  if (alias && !ALIAS.test(alias)) return fail('invalid_alias');
  if (email && !EMAIL.test(email)) return fail('invalid_email');

  const buckets: [string, { max: number; window: number }][] = [[`avail-ip:${ip}`, LIMITS.availIp]];
  if (email) buckets.push([`avail-email-ip:${ip}`, LIMITS.availEmail]);
  for (const [key, rule] of buckets) {
    const wait = await hit(key, rule);
    if (wait) return fail('rate_limited', { retry_after: wait });
  }

  const result: Reply = { ok: true };
  if (alias) {
    // en ilike, `_` vale por cualquier letra: se escapa para comparar el alias tal cual
    const taken = await admin.from('profiles').select('id').ilike('alias', alias.replace(/_/g, '\\_')).maybeSingle();
    if (taken.error) throw taken.error;
    result.alias_available = !taken.data;
  }
  if (email) {
    const { data, error } = await admin.rpc('find_auth_user', { p_email: email });
    if (error) throw error;
    const existing = (data as { id: string; confirmed: boolean }[] | null)?.[0];
    // un registro sin verificar no cuenta: register lo sustituye
    result.email_available = !existing || !existing.confirmed;
  }
  return reply(result);
}

async function notifyPasswordChanged(req: Request, ip: string, lang: Lang) {
  const me = await caller(req);
  if (!me) return fail('unauthorized');
  const result = await deliver({ kind: 'password_changed', email: me.email, userId: me.id, ip, lang });
  return result.ok ? reply({ ok: true }) : fail(result.error, { retry_after: result.retry_after });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('invalid_request');
  if (!SUPABASE_URL || !SERVICE_KEY || !RESEND_KEY) {
    console.error('Faltan variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o RESEND_API_KEY');
    return fail('server');
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const ip = clientIp(req);
    switch (body.action) {
      case 'register': return await register(body, ip);
      case 'check_availability': return await checkAvailability(body, ip);
      case 'send': return await send(req, body, ip);
      case 'verify': return await verify(req, body, ip);
      case 'notify_password_changed': return await notifyPasswordChanged(req, ip, langOf(body));
      default: return fail('invalid_request');
    }
  } catch (e) {
    console.error('nexo-auth:', e);
    return fail('server');
  }
});
