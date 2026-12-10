-- ============================================================
-- Nexo Gamer · Esquema de base de datos para Supabase
-- Ejecuta TODO este archivo en: Supabase > SQL Editor > Run
-- Se puede ejecutar más de una vez sin perder datos.
-- ============================================================

create extension if not exists pg_net;
create extension if not exists pgcrypto with schema extensions;  -- para comprobar la contraseña

-- ---------- TABLAS ----------

create table if not exists public.games (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  genre        text not null default '',
  platforms    text[] not null default '{}',
  description  text not null default '',
  release_year int,
  cover_url    text,                 -- portada vertical
  banner_url   text,                 -- imagen horizontal
  accent_color text not null default '#6366f1',
  steam_app_id int unique,           -- id en Steam: de él salen las portadas
  is_featured  boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  alias           text not null check (alias ~ '^[a-z0-9]{3,20}$'),
  avatar_icon     text not null default 'gamepad',
  avatar_color    text not null default '#6366f1',
  bio             text not null default 'Estoy en NexoGamer!' check (char_length(bio) <= 160),
  current_game_id uuid references public.games (id) on delete set null,
  playing_since   timestamptz,
  playing_source  text check (playing_source in ('manual', 'steam')),
  last_seen       timestamptz,
  created_at      timestamptz not null default now()
);

-- El alias es único sin distinguir mayúsculas ("Neo" = "neo").
-- El correo único ya lo garantiza Supabase Auth.
create unique index if not exists profiles_alias_unique on public.profiles (lower(alias));
create index if not exists profiles_current_game_idx on public.profiles (current_game_id);

-- Alias: solo minúsculas y números. Adapta los que ya existieran ("Neo_X" pasa a "neox").
alter table public.profiles drop constraint if exists profiles_alias_check;
do $$
declare
  p    record;
  base text;
begin
  for p in select id, alias from public.profiles where alias !~ '^[a-z0-9]{3,20}$' order by created_at loop
    base := regexp_replace(lower(p.alias), '[^a-z0-9]', '', 'g');
    if length(base) < 3 then
      base := 'player' || base;
    end if;
    -- si otro jugador ya lo usa, se le añade parte de su identificador
    if exists (select 1 from public.profiles where lower(alias) = base and id <> p.id) then
      base := left(base, 14) || substr(replace(p.id::text, '-', ''), 1, 6);
    end if;
    update public.profiles set alias = base where id = p.id;
  end loop;
end $$;
alter table public.profiles add constraint profiles_alias_check check (alias ~ '^[a-z0-9]{3,20}$');

create table if not exists public.friendships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);
create index if not exists friendships_requester_idx on public.friendships (requester_id);

create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  content     text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);

create index if not exists messages_pair_idx
  on public.messages (least(sender_id, receiver_id), greatest(sender_id, receiver_id), created_at desc);
create index if not exists messages_unread_idx
  on public.messages (receiver_id) where read_at is null;

create table if not exists public.linked_accounts (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  provider      text not null check (provider in ('steam', 'xbox', 'psn')),
  external_id   text not null check (char_length(external_id) between 1 and 64),
  external_name text not null check (char_length(external_name) between 1 and 64),
  verified      boolean not null default false,  -- reservado: hoy ninguna cuenta se verifica
  linked_at     timestamptz not null default now(),
  primary key (user_id, provider)
);

-- Una cuenta verificada solo puede pertenecer a un jugador
create unique index if not exists linked_accounts_verified_unique
  on public.linked_accounts (provider, external_id) where verified;

create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

-- ---------- HISTORIAL DE NOTIFICACIONES ----------
-- Los últimos 25 avisos de cada jugador (pestaña Notificaciones). Uno por etiqueta: un chat con
-- varios mensajes, o un amigo que cambia de juego, ocupan una sola línea que vuelve arriba.
create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,  -- quien la recibe
  from_id    uuid not null references public.profiles (id) on delete cascade,  -- quien la provoca
  type       text not null,
  tag        text not null,
  title      text not null,
  body       text not null,
  message_id bigint,  -- en los avisos de chat: si se edita o borra, aquí también cambia
  created_at timestamptz not null default now(),
  unique (user_id, tag)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------- BLOQUEOS Y REPORTES ----------
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

-- Los revisa el administrador en Supabase (Table Editor > reports)
create table if not exists public.reports (
  id             bigint generated always as identity primary key,
  reporter_id    uuid references public.profiles (id) on delete set null,
  reported_id    uuid references public.profiles (id) on delete set null,
  reported_alias text not null,
  reason         text not null check (reason in ('abuse', 'spam', 'sexual', 'impersonation', 'cheating', 'other')),
  details        text not null default '' check (char_length(details) <= 500),
  messages       jsonb not null default '[]',  -- copia del chat al reportar: aunque lo borren, queda
  status         text not null default 'pending' check (status in ('pending', 'reviewed')),
  created_at     timestamptz not null default now()
);

-- ---------- COLUMNAS Y TABLAS DE SINCRONIZACIÓN Y GP ----------

-- Hora del último cambio de cada dato editable: gana siempre el más reciente
alter table public.profiles add column if not exists field_times jsonb not null default '{}';
alter table public.profiles add column if not exists gp int not null default 0;

-- País (código ISO, p. ej. ES) e idiomas (p. ej. es). Vacío = sin indicar.
alter table public.profiles add column if not exists country text not null default ''
  check (country ~ '^([A-Z]{2})?$');
alter table public.profiles add column if not exists lang_primary text not null default ''
  check (lang_primary ~ '^([a-z]{2})?$');
alter table public.profiles add column if not exists lang_secondary text not null default ''
  check (lang_secondary ~ '^([a-z]{2})?$');
create index if not exists profiles_country_idx on public.profiles (country);
create index if not exists profiles_lang_primary_idx on public.profiles (lang_primary);
create index if not exists profiles_lang_secondary_idx on public.profiles (lang_secondary);

-- Plataforma principal del jugador. Vacío = aún no la ha elegido.
alter table public.profiles add column if not exists platform text not null default ''
  check (platform in ('', 'pc', 'playstation', 'xbox', 'switch', 'mobile'));
create index if not exists profiles_platform_idx on public.profiles (platform);

-- Privacidad: si es falso, los demás te ven desconectado y no ven a qué juegas
alter table public.profiles add column if not exists show_online boolean not null default true;

-- Juegos favoritos: salen primero en las listas
alter table public.profiles add column if not exists favorite_games uuid[] not null default '{}';

-- Suscripción: es PRO Player mientras esta fecha no haya pasado (null: nunca lo ha sido).
-- Para regalar PRO a alguien, escribe aquí la fecha en Table Editor > profiles.
alter table public.profiles add column if not exists pro_until timestamptz;

-- Identificador creado en el teléfono: evita duplicar mensajes al reintentar
alter table public.messages add column if not exists client_id uuid;
create unique index if not exists messages_client_unique on public.messages (sender_id, client_id);

-- Frase por defecto: nadie se queda sin ella
alter table public.profiles alter column bio set default 'Estoy en NexoGamer!';
update public.profiles set bio = 'Estoy en NexoGamer!' where btrim(bio) = '';

-- ---------- ESTADOS, EDICIÓN Y BORRADO DE MENSAJES ----------
-- Enviado = created_at · Recibido = delivered_at · Leído = read_at
alter table public.messages add column if not exists delivered_at timestamptz;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;
-- permite a la app descargar solo lo que ha cambiado
alter table public.messages add column if not exists updated_at timestamptz not null default now();

-- Un mensaje eliminado pierde su texto
alter table public.messages drop constraint if exists messages_content_check;
alter table public.messages add constraint messages_content_check
  check (deleted_at is not null or char_length(btrim(content)) between 1 and 2000);

-- Las horas las pone el servidor y un estado nunca retrocede
create or replace function public.stamp_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.read_at is not null then
    new.read_at := old.read_at;
  elsif new.read_at is not null then
    new.read_at := now();
  end if;

  if old.delivered_at is not null then
    new.delivered_at := old.delivered_at;
  elsif new.read_at is not null then
    new.delivered_at := new.read_at;
  end if;

  -- nunca retrocede, aunque dos cambios lleguen a la vez: si no, la app descartaría el último
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 millisecond');
  return new;
end;
$$;

drop trigger if exists on_message_changed on public.messages;
create trigger on_message_changed
  before update on public.messages
  for each row execute function public.stamp_message();

update public.messages set delivered_at = read_at where delivered_at is null and read_at is not null;

-- ---------- COPIA LOCAL EN EL TELÉFONO ----------
-- La app guarda juegos, jugadores y chats, y solo pide lo que cambió desde la
-- última vez. Estas fechas le dicen qué ha cambiado.
alter table public.games add column if not exists updated_at timestamptz not null default now();
alter table public.profiles add column if not exists info_updated_at timestamptz not null default now();
create index if not exists messages_sender_changes_idx on public.messages (sender_id, updated_at, id);
create index if not exists messages_receiver_changes_idx on public.messages (receiver_id, updated_at, id);

create or replace function public.stamp_game()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists on_game_changed on public.games;
create trigger on_game_changed
  before update on public.games
  for each row when (old.* is distinct from new.*) execute function public.stamp_game();

-- Solo cuentan los datos que se ven: estar en línea no obliga a volver a descargar el perfil
create or replace function public.stamp_player()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.info_updated_at := now();
  return new;
end;
$$;

drop trigger if exists on_player_changed on public.profiles;
create trigger on_player_changed
  before update on public.profiles
  for each row when (
    (old.alias, old.bio, old.avatar_icon, old.avatar_color, old.gp, old.country, old.lang_primary, old.lang_secondary, old.platform, old.pro_until)
    is distinct from
    (new.alias, new.bio, new.avatar_icon, new.avatar_color, new.gp, new.country, new.lang_primary, new.lang_secondary, new.platform, new.pro_until)
  ) execute function public.stamp_player();

-- Sus cuentas enlazadas forman parte del perfil guardado
create or replace function public.stamp_player_accounts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set info_updated_at = now() where id = coalesce(new.user_id, old.user_id);
  return null;
end;
$$;

drop trigger if exists on_accounts_changed on public.linked_accounts;
create trigger on_accounts_changed
  after insert or update or delete on public.linked_accounts
  for each row execute function public.stamp_player_accounts();

-- Cuántos GP da cada acción. Cambia los valores aquí o en Table Editor.
create table if not exists public.gp_rules (
  code        text primary key,
  points      int not null check (points >= 0),
  description text not null default ''
);

insert into public.gp_rules (code, points, description) values
  ('link_steam',  50, 'Añadir tu nombre de Steam'),
  ('link_xbox',   50, 'Añadir tu gamertag de Xbox'),
  ('link_psn',    50, 'Añadir tu Online ID de PlayStation'),
  ('friendship',  25, 'Hacer un nuevo amigo'),
  ('daily',       10, 'Racha diaria: 10 GP el primer día y 10 más por cada día seguido, hasta 7. Después vuelve a empezar'),
  ('pro',          0, 'Suscripción PRO Player (se paga con GP; no da puntos)')
on conflict (code) do nothing;

-- La racha ahora dura 7 días (solo cambia el texto original, no el que hayas escrito tú)
update public.gp_rules
set description = 'Racha diaria: 10 GP el primer día y 10 más por cada día seguido, hasta 7. Después vuelve a empezar'
where code = 'daily' and description = 'Racha diaria: 10 GP el primer día y 10 más por cada día seguido';

-- Steam pasa a valer como las demás (solo cambia el valor original, no los tuyos)
update public.gp_rules set points = 50, description = 'Añadir tu nombre de Steam'
where code = 'link_steam' and description = 'Enlazar Steam (verificado)';

-- Historial de GP. La clave única impide cobrar dos veces lo mismo.
create table if not exists public.gp_transactions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  code       text not null references public.gp_rules (code),
  ref        text not null default '',   -- p. ej. id del amigo
  proof      text,                       -- p. ej. id de Steam: solo cobra una vez en toda la app
  points     int not null,
  created_at timestamptz not null default now(),
  unique (user_id, code, ref)
);
create unique index if not exists gp_proof_unique
  on public.gp_transactions (code, proof) where proof is not null;

-- ---------- SEGURIDAD DE LA CUENTA ----------
-- · Código de acceso por correo (lo envía la función nexo-auth con Resend): verifica el correo,
--   recupera la contraseña y es el segundo paso de la verificación en dos pasos.
-- · Una sola sesión por cuenta: al entrar en otro dispositivo, el anterior se cierra.
-- · Límites de peticiones y registro de cada correo que se intenta enviar.

-- access_token guarda la HUELLA del código (nunca el código). Se rellena al enviarlo y se
-- borra en cuanto se valida, caduca o se agotan los intentos. Solo hay uno vigente por jugador.
alter table public.profiles add column if not exists access_token text;
alter table public.profiles add column if not exists access_token_purpose text
  check (access_token_purpose in ('verify', 'reset', 'login', 'enable_2fa', 'disable_2fa'));
alter table public.profiles add column if not exists access_token_expires_at timestamptz;
alter table public.profiles add column if not exists access_token_attempts int not null default 0;
alter table public.profiles add column if not exists two_factor_enabled boolean not null default false;

-- Sesión activa de cada jugador. pending_session_id es un inicio de sesión que aún
-- espera su código de la verificación en dos pasos: no cierra la sesión activa.
create table if not exists public.device_sessions (
  user_id            uuid primary key references public.profiles (id) on delete cascade,
  session_id         uuid,
  pending_session_id uuid,
  updated_at         timestamptz not null default now()
);

-- Peticiones por clave (ip, correo, jugador...) dentro de una ventana de tiempo
create table if not exists public.rate_limits (
  key          text primary key,
  hits         int not null default 0,
  window_start timestamptz not null default now()
);

-- Cada intento de enviar un correo, salga o no. Sirve para saber cuántas veces lo ha pedido cada persona.
create table if not exists public.email_requests (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete set null,
  email      text not null,
  purpose    text not null check (purpose in
               ('verify', 'reset', 'login', 'enable_2fa', 'disable_2fa', 'password_changed')),
  ip         text,
  outcome    text not null check (outcome in ('sent', 'rate_limited', 'failed', 'ignored')),
  detail     text,
  created_at timestamptz not null default now()
);
create index if not exists email_requests_email_idx on public.email_requests (lower(email), created_at desc);
create index if not exists email_requests_user_idx on public.email_requests (user_id, created_at desc);
create index if not exists email_requests_ip_idx on public.email_requests (ip, created_at desc);

-- ¿Es esta la sesión activa de la cuenta? Sin fila todavía = cuenta anterior a este sistema
-- o inicio de sesión que aún no se ha registrado: se permite.
create or replace function public.session_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.device_sessions d
    where d.user_id = auth.uid()
      and d.session_id is distinct from nullif(auth.jwt() ->> 'session_id', '')::uuid
  );
$$;

-- NX001 no está entre los errores "permanentes" de la app: lo pendiente no se descarta
create or replace function public.assert_session()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.session_active() then
    raise exception 'session_replaced' using errcode = 'NX001';
  end if;
end;
$$;

-- Deja esta como la única sesión de la cuenta y cierra las demás
create or replace function public.activate_session(p_user uuid, p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.device_sessions (user_id, session_id, pending_session_id)
  values (p_user, p_session, null)
  on conflict (user_id) do update
    set session_id = excluded.session_id, pending_session_id = null, updated_at = now();
  begin
    delete from auth.sessions where user_id = p_user and id <> p_session;
  exception when others then
    -- aunque no se pudieran borrar, las demás ya no son la sesión activa
    raise warning 'activate_session: %', sqlerrm;
  end;
end;
$$;

-- La app lo llama tras iniciar sesión (p_takeover = true: "entro yo y echo al otro") y al abrirse
-- con una sesión guardada (false: si otro dispositivo ha entrado mientras tanto, devuelve 'replaced').
-- Devuelve 'active', 'two_factor' (falta el código del correo) o 'replaced'.
-- p_from: id de la sesión activa que se renueva (cambio de contraseña); solo la conoce su dueño.
create or replace function public.claim_session(p_takeover boolean default false, p_from uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me         uuid := auth.uid();
  sid        uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  needs_code boolean;
  cur        public.device_sessions;
begin
  if me is null or sid is null then
    raise exception 'Sesión no válida';
  end if;

  -- dos inicios de sesión a la vez se atienden de uno en uno
  select two_factor_enabled into needs_code from public.profiles where id = me for update;
  if not found then
    raise exception 'Perfil no encontrado';
  end if;
  select * into cur from public.device_sessions where user_id = me;

  if cur.session_id = sid then
    return 'active';
  end if;
  if cur.pending_session_id = sid then
    return 'two_factor';
  end if;
  if cur.session_id is not null and not p_takeover then
    return 'replaced';
  end if;

  if p_from is not null and cur.session_id = p_from then
    perform public.activate_session(me, sid);
    return 'active';
  end if;

  if coalesce(needs_code, false) then
    insert into public.device_sessions (user_id, pending_session_id) values (me, sid)
    on conflict (user_id) do update set pending_session_id = excluded.pending_session_id, updated_at = now();
    return 'two_factor';
  end if;

  perform public.activate_session(me, sid);
  return 'active';
end;
$$;

-- Estado de seguridad del jugador (lo que se ve en Perfil > Seguridad)
create or replace function public.security_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('two_factor', p.two_factor_enabled) from public.profiles p where p.id = auth.uid();
$$;

-- Cierra todas las sesiones de una cuenta (tras recuperar la contraseña)
create or replace function public.revoke_user_sessions(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.device_sessions where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
end;
$$;

-- Cuenta una petición. Devuelve { allowed, hits, retry_after }. Las rechazadas también cuentan,
-- pero la ventana no se alarga: pasado su tiempo, la clave vuelve a empezar.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  n       int;
  started timestamptz;
begin
  insert into public.rate_limits as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start <= now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start <= now() - make_interval(secs => p_window_seconds)
                        then now() else r.window_start end
  returning hits, window_start into n, started;

  -- limpieza ocasional para que la tabla no crezca sin fin
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  return jsonb_build_object(
    'allowed', n <= p_max,
    'hits', n,
    'retry_after', greatest(0, ceil(extract(epoch from (started + make_interval(secs => p_window_seconds) - now())))::int)
  );
end;
$$;

-- Busca una cuenta por su correo (la app no puede leer auth.users)
create or replace function public.find_auth_user(p_email text)
returns table (id uuid, confirmed boolean) language sql stable security definer set search_path = '' as $$
  select u.id, u.email_confirmed_at is not null as confirmed
  from auth.users u
  where lower(u.email) = lower(btrim(p_email)) and u.deleted_at is null
  limit 1;
$$;

-- Guarda un código nuevo; sustituye al anterior
create or replace function public.store_access_token(p_user uuid, p_purpose text, p_hash text, p_ttl_seconds int)
returns void language sql security definer set search_path = '' as $$
  update public.profiles
  set access_token = p_hash,
      access_token_purpose = p_purpose,
      access_token_expires_at = now() + make_interval(secs => p_ttl_seconds),
      access_token_attempts = 0
  where id = p_user;
$$;

-- Comprueba un código: 'ok' | 'invalid' | 'expired' | 'locked'. Si es correcto se borra;
-- tras 5 fallos también se borra y hay que pedir otro.
create or replace function public.consume_access_token(p_user uuid, p_purpose text, p_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = p_user for update;
  if not found or p.access_token is null or p.access_token_purpose is distinct from p_purpose then
    return 'invalid';
  end if;

  if p.access_token_expires_at < now() or p.access_token_attempts >= 5 then
    update public.profiles
    set access_token = null, access_token_purpose = null, access_token_expires_at = null, access_token_attempts = 0
    where id = p_user;
    return case when p.access_token_attempts >= 5 then 'locked' else 'expired' end;
  end if;

  if p.access_token <> p_hash then
    update public.profiles
    set access_token_attempts = access_token_attempts + 1
    where id = p_user;
    return 'invalid';
  end if;

  update public.profiles
  set access_token = null, access_token_purpose = null, access_token_expires_at = null, access_token_attempts = 0
  where id = p_user;
  return 'ok';
end;
$$;

-- ---------- ALIAS (un cambio cada 30 días, 15 los PRO) Y ÚLTIMA VEZ EN LÍNEA ----------

-- Cuándo cambió el jugador su alias por última vez (null: aún no lo ha cambiado)
alter table public.profiles add column if not exists alias_changed_at timestamptz;
-- last_seen se borra al salir (así deja de estar en línea): esta fecha se conserva
alter table public.profiles add column if not exists last_online_at timestamptz;
update public.profiles set last_online_at = last_seen where last_online_at is null and last_seen is not null;

-- Todos los alias que ha usado cada jugador (Table Editor > alias_history)
create table if not exists public.alias_history (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  old_alias  text,  -- null: el de su registro
  new_alias  text not null,
  changed_at timestamptz not null default now()
);
create index if not exists alias_history_user_idx on public.alias_history (user_id, changed_at);

-- El límite solo afecta al propio jugador: desde Supabase puedes renombrar a quien quieras
create or replace function public.guard_alias()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = old.id then
    if old.alias_changed_at > now() - make_interval(days => case when old.pro_until > now() then 15 else 30 end) then
      raise exception 'alias_cooldown' using errcode = 'NX004';
    end if;
    new.alias_changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists on_alias_change on public.profiles;
create trigger on_alias_change
  before update of alias on public.profiles
  for each row when (old.alias is distinct from new.alias) execute function public.guard_alias();

create or replace function public.log_alias()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.alias_history (user_id, old_alias, new_alias)
  values (new.id, case when tg_op = 'UPDATE' then old.alias end, new.alias);
  return null;
end;
$$;

drop trigger if exists on_alias_created on public.profiles;
create trigger on_alias_created
  after insert on public.profiles
  for each row execute function public.log_alias();

drop trigger if exists on_alias_logged on public.profiles;
create trigger on_alias_logged
  after update of alias on public.profiles
  for each row when (old.alias is distinct from new.alias) execute function public.log_alias();

-- El alias actual de quienes ya tenían cuenta
insert into public.alias_history (user_id, new_alias, changed_at)
select p.id, p.alias, p.created_at from public.profiles p
where not exists (select 1 from public.alias_history h where h.user_id = p.id);

-- ---------- VISTA DE ESTADO DE JUGADORES ----------
-- En línea  = app abierta (latido en los últimos 90 s). Al salir o cerrar sesión se quita.
-- "Jugando" = no cuenta como estar en línea; caduca solo a las 4 horas.

-- La app solo lee jugadores a través de esta vista, que oculta la presencia de quien
-- no quiere mostrarla. Se ejecuta con los permisos de su dueño porque la tabla
-- profiles no se puede leer directamente.
create or replace view public.player_status
with (security_invoker = false) as
select
  p.id,
  p.alias,
  p.avatar_icon,
  p.avatar_color,
  p.bio,
  case when v.visible then p.last_seen end as last_seen,
  case when v.visible and p.playing_since > now() - interval '4 hours' then p.current_game_id end as current_game_id,
  case when v.visible and p.playing_since > now() - interval '4 hours' then p.playing_since end as playing_since,
  v.visible and coalesce(p.last_seen > now() - interval '90 seconds', false) as is_online,
  p.gp,
  p.country,
  p.lang_primary,
  p.lang_secondary,
  case when p.id = auth.uid() then p.show_online end as show_online,  -- solo lo ves tú
  p.platform,
  case when p.id = auth.uid() then p.favorite_games end as favorite_games,  -- solo los ves tú
  -- como la presencia: solo si ese jugador se muestra en línea
  case when v.visible then p.last_online_at end as last_online_at,
  case when p.id = auth.uid() and p.alias_changed_at > now() - v.alias_wait
       then p.alias_changed_at + v.alias_wait end as alias_locked_until,
  p.pro_until,
  v.pro as is_pro  -- para ordenar las búsquedas
from public.profiles p
cross join lateral (select
  coalesce(p.show_online or p.id = auth.uid(), false) as visible,
  coalesce(p.pro_until > now(), false) as pro,
  make_interval(days => case when p.pro_until > now() then 15 else 30 end) as alias_wait
) v
-- entre dos jugadores con un bloqueo (en cualquier sentido) no se ven
where not exists (
  select 1 from public.blocks b
  where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
     or (b.blocker_id = p.id and b.blocked_id = auth.uid())
);
alter view public.player_status set (security_invoker = false);

-- ---------- ALTA AUTOMÁTICA DEL PERFIL ----------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, alias, platform)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'alias'), ''),
             'player' || substr(replace(new.id::text, '-', ''), 1, 12)),
    case when new.raw_user_meta_data ->> 'platform' in ('pc', 'playstation', 'xbox', 'switch', 'mobile')
         then new.raw_user_meta_data ->> 'platform' else '' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles para usuarios que ya existieran antes de ejecutar este archivo
insert into public.profiles (id, alias)
select u.id, 'player' || substr(replace(u.id::text, '-', ''), 1, 12)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

-- ---------- FUNCIONES QUE USA LA APP ----------

create or replace function public.alias_available(p_alias text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(alias) = lower(btrim(p_alias)));
$$;

-- La app del destinatario confirma que ya tiene los mensajes
create or replace function public.mark_delivered()
returns void language sql security definer set search_path = '' as $$
  select public.assert_session();
  update public.messages set delivered_at = now()
  where receiver_id = auth.uid() and read_at is null and delivered_at is null;
$$;

create or replace function public.heartbeat()
returns void language sql security definer set search_path = '' as $$
  select public.assert_session();
  update public.profiles set last_seen = now(), last_online_at = now() where id = auth.uid();
  select public.mark_delivered();
$$;

-- Solo el autor, y solo durante la primera hora. Se busca por el id del
-- teléfono (client_id) o el del servidor; si el mensaje no llegó a salir, no hace nada.
create or replace function public.edit_message(p_content text, p_client_id uuid default null, p_id bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
begin
  perform public.assert_session();
  select * into m from public.messages
  where sender_id = auth.uid() and (id = p_id or client_id = p_client_id)
  for update;
  if not found then
    return null;
  end if;
  if m.deleted_at is not null or m.content = btrim(p_content) then
    return to_jsonb(m);
  end if;
  if m.created_at < now() - interval '1 hour' or not public.are_friends(m.sender_id, m.receiver_id) then
    raise exception 'No se puede editar';
  end if;

  update public.messages set content = btrim(p_content), edited_at = now()
  where id = m.id returning * into m;
  return to_jsonb(m);
end;
$$;

create or replace function public.delete_message(p_client_id uuid default null, p_id bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
begin
  perform public.assert_session();
  select * into m from public.messages
  where sender_id = auth.uid() and (id = p_id or client_id = p_client_id)
  for update;
  if not found then
    return null;
  end if;
  if m.deleted_at is not null then
    return to_jsonb(m);
  end if;
  if m.created_at < now() - interval '1 hour' then
    raise exception 'No se puede eliminar';
  end if;

  update public.messages set content = '', edited_at = null, deleted_at = now()
  where id = m.id returning * into m;
  return to_jsonb(m);
end;
$$;

create or replace function public.go_offline()
returns void language sql security definer set search_path = '' as $$
  update public.profiles
  set last_seen = null, last_online_at = case when last_seen is null then last_online_at else now() end
  where id = auth.uid();
$$;

create or replace function public.set_playing(p_game uuid default null)
returns void language sql security definer set search_path = '' as $$
  select public.assert_session();
  update public.profiles
  set current_game_id = p_game,
      playing_since   = case when p_game is null then null else now() end,
      playing_source  = case when p_game is null then null else 'manual' end,
      field_times     = jsonb_set(field_times, '{playing}', to_jsonb(now()))
  where id = auth.uid();
$$;

-- Cambia el alias propio. Devuelve 'ok', 'taken', 'invalid' o 'cooldown'
create or replace function public.change_alias(p_alias text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.assert_session();
  if me is null then
    raise exception 'Sesión no válida';
  end if;
  if coalesce(p_alias, '') !~ '^[a-z0-9]{3,20}$' then
    return 'invalid';
  end if;
  begin
    update public.profiles
    set alias = p_alias, field_times = jsonb_set(field_times, '{alias}', to_jsonb(now()))
    where id = me and alias <> p_alias;
  exception
    when unique_violation then return 'taken';
    when sqlstate 'NX004' then return 'cooldown';
  end;
  return 'ok';
end;
$$;

create or replace function public.game_player_counts()
returns table (game_id uuid, players bigint)
language sql stable security invoker set search_path = '' as $$
  select s.current_game_id, count(*)
  from public.player_status s
  where s.current_game_id is not null
  group by s.current_game_id;
$$;

-- Envía solicitud; si la otra persona ya te la había enviado, la acepta.
create or replace function public.send_friend_request(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f  public.friendships;
begin
  perform public.assert_session();
  if me is null or me = p_user then
    raise exception 'Solicitud no válida';
  end if;
  if exists (
    select 1 from public.blocks
    where (blocker_id = me and blocked_id = p_user) or (blocker_id = p_user and blocked_id = me)
  ) then
    raise exception 'Solicitud no válida';
  end if;

  select * into f from public.friendships
  where least(requester_id, addressee_id) = least(me, p_user)
    and greatest(requester_id, addressee_id) = greatest(me, p_user);

  if not found then
    insert into public.friendships (requester_id, addressee_id) values (me, p_user);
    return 'pending';
  end if;

  if f.status = 'pending' and f.addressee_id = me then
    update public.friendships set status = 'accepted' where id = f.id;
    return 'accepted';
  end if;

  return f.status;
end;
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester_id, addressee_id) = least(a, b)
      and greatest(requester_id, addressee_id) = greatest(a, b)
  );
$$;

-- La lista de chats ya la calcula la app con su copia local
drop function if exists public.conversations();

-- A quién has bloqueado (va dentro de pull_changes)
create or replace function public.blocked_users()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.assert_session();
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'alias', p.alias, 'avatar_icon', p.avatar_icon, 'avatar_color', p.avatar_color,
    'platform', p.platform, 'pro_until', p.pro_until) order by b.created_at desc), '[]')
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid();
$$;

-- Cuesta justo lo que da la racha reclamada 30 días seguidos desde el día 1 (con 10 GP: 1150)
create or replace function public.pro_price()
returns int language sql stable security definer set search_path = '' as $$
  select (sum(d % 7 + 1) * coalesce((select points from public.gp_rules where code = 'daily'), 10))::int
  from generate_series(0, 29) as d;
$$;

-- Una sola llamada con todo lo que el teléfono todavía no tiene
create or replace function public.pull_changes(
  p_games_since timestamptz default null,  -- último cambio de juegos que ya tiene
  p_players     jsonb       default '{}',  -- { id: versión que ya tiene }
  p_after_at    timestamptz default null,  -- último cambio de mensajes que ya tiene...
  p_after_id    bigint      default 0      -- ...y su id, para seguir por páginas
)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.assert_session();
  with blocked as (  -- a quienes has bloqueado: ni su perfil ni sus chats se descargan
    select b.blocked_id as id from public.blocks b where b.blocker_id = auth.uid()
  ),
  everyone as (  -- amigos, solicitudes y gente con la que has chateado
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f where auth.uid() in (f.requester_id, f.addressee_id)
    union
    select case when m.sender_id = auth.uid() then m.receiver_id else m.sender_id end
    from public.messages m where auth.uid() in (m.sender_id, m.receiver_id)
  ),
  related as (
    select e.id from everyone e where e.id not in (select id from blocked)
  ),
  changed_messages as (
    select m.* from public.messages m
    where auth.uid() in (m.sender_id, m.receiver_id)
      and (p_after_at is null or (m.updated_at, m.id) > (p_after_at, p_after_id))
      and not exists (select 1 from blocked b where b.id in (m.sender_id, m.receiver_id))
    order by m.updated_at, m.id
    limit 500
  )
  select jsonb_build_object(
    'games', (
      select coalesce(jsonb_agg(to_jsonb(g)), '[]') from public.games g
      where p_games_since is null or g.updated_at > p_games_since),
    'game_ids', (select coalesce(jsonb_agg(g.id), '[]') from public.games g),
    'gp_rules', (select coalesce(jsonb_agg(to_jsonb(r) order by r.points desc, r.code), '[]') from public.gp_rules r
                 where r.code <> 'pro'),
    'pro_price', public.pro_price(),
    'notifications', (
      select coalesce(jsonb_agg(x.item order by x.created_at desc, x.id desc), '[]')
      from (
        select n.id, n.created_at, jsonb_build_object(
          'id', n.id, 'type', n.type, 'title', n.title, 'created_at', n.created_at,
          'body', case
            when m.deleted_at is not null then '🚫 Mensaje eliminado'
            when m.edited_at is null then n.body
            when length(m.content) > 140 then left(m.content, 139) || '…'
            else m.content end,
          'from', jsonb_build_object('id', p.id, 'alias', p.alias, 'avatar_icon', p.avatar_icon,
            'avatar_color', p.avatar_color, 'pro_until', p.pro_until)) as item
        from public.notifications n
        join public.profiles p on p.id = n.from_id
        left join public.messages m on m.id = n.message_id
        where n.user_id = auth.uid() and n.from_id not in (select id from blocked)
        order by n.created_at desc, n.id desc
        limit 25
      ) x),
    'friendships', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'requester_id', f.requester_id, 'addressee_id', f.addressee_id, 'status', f.status
      ) order by f.created_at, f.id), '[]')
      from public.friendships f where auth.uid() in (f.requester_id, f.addressee_id)),
    'related', (select coalesce(jsonb_agg(r.id), '[]') from related r),
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'alias', p.alias, 'avatar_icon', p.avatar_icon, 'avatar_color', p.avatar_color,
        'bio', p.bio, 'gp', p.gp, 'country', p.country,
        'lang_primary', p.lang_primary, 'lang_secondary', p.lang_secondary, 'platform', p.platform,
        'pro_until', p.pro_until,
        'version', p.info_updated_at,
        'accounts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.provider), '[]')
                     from public.linked_accounts a where a.user_id = p.id)
      )), '[]')
      from public.profiles p join related r on r.id = p.id
      where nullif(p_players ->> p.id::text, '')::timestamptz is distinct from p.info_updated_at),
    -- player_status ya oculta a quien no quiere mostrarse en línea
    'presence', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'is_online', s.is_online, 'current_game_id', s.current_game_id,
        'last_online_at', s.last_online_at)), '[]')
      from public.player_status s join related r on r.id = s.id),
    'messages', (select coalesce(jsonb_agg(to_jsonb(c) order by c.updated_at, c.id), '[]') from changed_messages c),
    -- ajustes de la cuenta: el teléfono los guarda para mostrarlos también sin conexión
    'blocked', public.blocked_users(),
    'two_factor', (select p.two_factor_enabled from public.profiles p where p.id = auth.uid())
  );
$$;

create or replace function public.register_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  select public.assert_session();
  insert into public.push_tokens (token, user_id)
  select p_token, auth.uid() where auth.uid() is not null
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
$$;

-- El token solo lo conoce su teléfono, así que se puede borrar aun sin sesión
create or replace function public.remove_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token;
$$;

-- ---------- SINCRONIZACIÓN SIN CONEXIÓN ----------
-- p_changes = { "alias": { "value": "Neo", "age": 120 }, ... }
-- "age" son los segundos que hace que se hizo el cambio en el teléfono (así no
-- importa si su reloj está mal). Cada dato se aplica solo si es más reciente que
-- el del servidor. Devuelve el estado final para actualizar la copia local.
create or replace function public.sync_profile(p_changes jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me       uuid := auth.uid();
  times    jsonb;
  item     record;
  val      text;
  changed  timestamptz;
  rejected jsonb := '[]';
begin
  perform public.assert_session();
  select field_times into times from public.profiles where id = me for update;
  if not found then
    raise exception 'Perfil no encontrado';
  end if;

  for item in select * from jsonb_each(p_changes) loop
    if item.key not in ('alias', 'avatar_icon', 'avatar_color', 'bio', 'country', 'lang_primary', 'lang_secondary',
                        'platform', 'show_online', 'playing', 'favorites', 'steam', 'xbox', 'psn') then
      continue;
    end if;

    val := coalesce(item.value ->> 'value', '');
    changed := now() - make_interval(secs => greatest(coalesce((item.value ->> 'age')::double precision, 0), 0));

    -- el servidor tiene un cambio más nuevo: se conserva
    if times ? item.key and (times ->> item.key)::timestamptz >= changed then
      continue;
    end if;

    begin
      if item.key = 'alias' then
        update public.profiles set alias = val where id = me;
      elsif item.key = 'avatar_icon' then
        update public.profiles set avatar_icon = val where id = me;
      elsif item.key = 'avatar_color' then
        update public.profiles set avatar_color = val where id = me;
      elsif item.key = 'bio' then
        update public.profiles set bio = coalesce(nullif(btrim(val), ''), 'Estoy en NexoGamer!') where id = me;
      elsif item.key = 'country' then
        update public.profiles set country = val where id = me;
      elsif item.key = 'lang_primary' then
        update public.profiles set lang_primary = val where id = me;
      elsif item.key = 'lang_secondary' then
        update public.profiles set lang_secondary = val where id = me;
      elsif item.key = 'platform' then
        update public.profiles set platform = val where id = me;
      elsif item.key = 'show_online' then
        update public.profiles set show_online = (val = 'true') where id = me;
      elsif item.key = 'playing' then
        update public.profiles
        set current_game_id = nullif(val, '')::uuid,
            playing_since   = case when val = '' then null else changed end,
            playing_source  = case when val = '' then null else 'manual' end
        where id = me;
      elsif item.key = 'favorites' then  -- ids separados por comas
        update public.profiles
        set favorite_games = coalesce(string_to_array(nullif(val, ''), ',')::uuid[], '{}')
        where id = me;
      elsif val = '' then
        delete from public.linked_accounts where user_id = me and provider = item.key;
      else
        insert into public.linked_accounts (user_id, provider, external_id, external_name)
        values (me, item.key, val, val)
        on conflict (user_id, provider)
        do update set external_id = excluded.external_id, external_name = excluded.external_name, verified = false;
      end if;
      times := jsonb_set(times, array[item.key], to_jsonb(changed));
    exception
      when unique_violation then
        rejected := rejected || jsonb_build_object('field', item.key, 'reason', 'taken');
      when sqlstate 'NX004' then
        rejected := rejected || jsonb_build_object('field', item.key, 'reason', 'cooldown');
      when sqlstate 'NX005' then
        rejected := rejected || jsonb_build_object('field', item.key, 'reason', 'premium');
      when check_violation or foreign_key_violation or invalid_text_representation then
        rejected := rejected || jsonb_build_object('field', item.key, 'reason', 'invalid');
    end;
  end loop;

  update public.profiles set field_times = times where id = me;

  return jsonb_build_object(
    'profile',  (select to_jsonb(s) from public.player_status s where s.id = me),
    'accounts', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.linked_accounts a where a.user_id = me),
    'rejected', rejected
  );
end;
$$;

-- ---------- GAMER POINTS (GP) ----------
-- Los GP solo se otorgan en el servidor. Para premiar algo nuevo:
-- añade una fila en gp_rules y llama a award_gp desde un trigger.

create or replace function public.award_gp(p_user uuid, p_code text, p_ref text default '', p_proof text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  earned int;
begin
  insert into public.gp_transactions (user_id, code, ref, proof, points)
  select p_user, r.code, p_ref, p_proof, r.points from public.gp_rules r where r.code = p_code
  on conflict do nothing
  returning points into earned;

  if earned is not null then
    update public.profiles set gp = gp + earned where id = p_user;
  end if;
end;
$$;

create or replace function public.gp_on_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_gp(new.user_id, 'link_' || new.provider, '',
                          case when new.verified then new.external_id end);
  return new;
end;
$$;

drop trigger if exists on_account_linked on public.linked_accounts;
create trigger on_account_linked
  after insert on public.linked_accounts
  for each row execute function public.gp_on_link();

create or replace function public.gp_on_friendship()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'accepted' then
    perform public.award_gp(new.requester_id, 'friendship', new.addressee_id::text);
    perform public.award_gp(new.addressee_id, 'friendship', new.requester_id::text);
  end if;
  return new;
end;
$$;

drop trigger if exists on_friendship_accepted on public.friendships;
create trigger on_friendship_accepted
  after insert or update of status on public.friendships
  for each row execute function public.gp_on_friendship();

-- GP por lo que ya existiera antes de crear el sistema (no se duplica)
select public.award_gp(user_id, 'link_' || provider, '', case when verified then external_id end)
from public.linked_accounts;
select public.award_gp(requester_id, 'friendship', addressee_id::text),
       public.award_gp(addressee_id, 'friendship', requester_id::text)
from public.friendships where status = 'accepted';

-- Funciones del antiguo inicio de sesión de Steam, que ya no se usa
drop function if exists public.add_steam_friends(uuid, text[]);
drop function if exists public.set_steam_playing(uuid, int);

-- ---------- NOTIFICACIONES PUSH (vía Expo) ----------

-- Envíos pendientes de revisar y control para no repetir avisos
create table if not exists public.push_requests (
  request_id bigint primary key,
  tokens     text[] not null,
  created_at timestamptz not null default now()
);

create table if not exists public.push_throttle (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Borra los teléfonos que Expo marca como dados de baja (app desinstalada, etc.)
create or replace function public.clean_push_tokens()
returns void language plpgsql security definer set search_path = '' as $$
begin
  with done as (
    delete from public.push_requests r
    using net._http_response h
    where h.id = r.request_id
    returning r.tokens, case when h.status_code = 200 then h.content::jsonb end as reply
  )
  delete from public.push_tokens t
  using done d, jsonb_array_elements(d.reply -> 'data') with ordinality as e(ticket, n)
  where e.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
    and t.token = d.tokens[e.n::int];

  delete from public.push_requests where created_at < now() - interval '1 day';
end;
$$;

drop function if exists public.send_push(uuid, text, text, text);

create or replace function public.send_push(p_user uuid, p_title text, p_body text, p_data jsonb, p_options jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  targets text[];
  payload jsonb;
  pending int;
  request bigint;
begin
  -- Se apunta en el historial aunque el jugador no tenga ningún teléfono registrado.
  -- Va en su propio bloque: si luego falla el envío, no se pierde.
  begin
    insert into public.notifications (user_id, from_id, type, tag, title, body, message_id)
    values (p_user, (p_data ->> 'from')::uuid, p_data ->> 'type', p_options ->> 'tag', p_title, p_body,
            (p_data ->> 'message')::bigint)
    on conflict (user_id, tag) do update
    set type = excluded.type, title = excluded.title, body = excluded.body,
        message_id = excluded.message_id, created_at = now();
    delete from public.notifications where id in (
      select id from public.notifications where user_id = p_user
      order by created_at desc, id desc offset 25);
  exception when others then
    raise warning 'save_notification: %', sqlerrm;
  end;

  begin
    perform public.clean_push_tokens();
  exception when others then
    raise warning 'clean_push_tokens: %', sqlerrm;
  end;

  begin
  -- Expo admite hasta 100 avisos por petición
  select array_agg(x.token) into targets from (
    select token from public.push_tokens where user_id = p_user order by updated_at desc limit 100
  ) x;
  if targets is null then
    return;
  end if;

  -- Número del icono de la app: mensajes sin leer + solicitudes recibidas
  select (select count(*) from public.messages m where m.receiver_id = p_user and m.read_at is null
            and not exists (select 1 from public.blocks b
                            where b.blocker_id = p_user and b.blocked_id = m.sender_id))
       + (select count(*) from public.friendships where addressee_id = p_user and status = 'pending')
  into pending;

  select jsonb_agg(jsonb_build_object(
           'to', u.token, 'title', p_title, 'body', p_body, 'sound', 'default',
           'priority', 'high', 'badge', pending,
           'data', p_data || jsonb_build_object('to', p_user)) || p_options
         order by u.n)
  into payload
  from unnest(targets) with ordinality as u(token, n);

  select net.http_post(
    url     := 'https://exp.host/--/api/v2/push/send',
    body    := payload,
    headers := '{"Content-Type": "application/json"}'::jsonb
  ) into request;

  insert into public.push_requests (request_id, tokens) values (request, targets)
  on conflict (request_id) do update set tokens = excluded.tokens, created_at = now();
  exception when others then
    -- un fallo del aviso nunca debe impedir guardar el mensaje
    raise warning 'send_push: %', sqlerrm;
  end;
end;
$$;

create or replace function public.notify_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who    text;
  unread int;
begin
  select alias into who from public.profiles where id = new.sender_id;
  select count(*) into unread from public.messages
  where sender_id = new.sender_id and receiver_id = new.receiver_id and read_at is null;

  perform public.send_push(
    new.receiver_id,
    case when unread > 1 then who || ' (' || unread || ' mensajes)' else who end,
    case when length(new.content) > 140 then left(new.content, 139) || '…' else new.content end,
    jsonb_build_object('type', 'message', 'from', new.sender_id, 'message', new.id),
    -- tag y threadId agrupan los avisos de un mismo chat
    jsonb_build_object('channelId', 'messages', 'categoryId', 'message',
                       'tag', 'chat-' || new.sender_id, 'threadId', 'chat-' || new.sender_id));
  return new;
end;
$$;

drop trigger if exists on_message_created on public.messages;
create trigger on_message_created
  after insert on public.messages
  for each row execute function public.notify_message();

-- Avisa de una solicitud nueva y de que han aceptado la tuya
create or replace function public.notify_friend_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text;
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      -- Enviar y cancelar una y otra vez no genera avisos: como mucho uno por hora
      insert into public.push_throttle (user_id, key)
      values (new.addressee_id, 'request:' || new.requester_id)
      on conflict (user_id, key) do update set sent_at = now()
      where public.push_throttle.sent_at < now() - interval '1 hour';

      if found then
        select alias into who from public.profiles where id = new.requester_id;
        perform public.send_push(
          new.addressee_id, 'Solicitud de amistad', who || ' quiere ser tu amigo',
          jsonb_build_object('type', 'friend_request', 'from', new.requester_id),
          jsonb_build_object('channelId', 'friends', 'categoryId', 'friendRequest',
                             'tag', 'friend-' || new.requester_id, 'threadId', 'friends'));
      end if;
    end if;
  elsif old.status = 'pending' and new.status = 'accepted' then
    select alias into who from public.profiles where id = new.addressee_id;
    perform public.send_push(
      new.requester_id, 'Solicitud aceptada', who || ' ya es tu amigo. ¡Escríbele!',
      jsonb_build_object('type', 'friend_accept', 'from', new.addressee_id),
      jsonb_build_object('channelId', 'friends',
                         'tag', 'friend-' || new.addressee_id, 'threadId', 'friends'));
  end if;
  return new;
end;
$$;

drop trigger if exists on_friend_request on public.friendships;
create trigger on_friend_request
  after insert or update of status on public.friendships
  for each row execute function public.notify_friend_request();

-- Avisa a los amigos cuando alguien empieza a jugar. No avisa si no se muestra en línea, ni de
-- cambios antiguos subidos tarde, ni más de una vez por hora del mismo juego (6 por hora en total).
create or replace function public.notify_playing()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  game_title text;
  friend     uuid;
begin
  if new.current_game_id is null or new.show_online is not true
     or new.playing_since is null or new.playing_since < now() - interval '10 minutes' then
    return new;
  end if;
  -- ya estaba en ese juego
  if old.current_game_id = new.current_game_id and old.playing_since > now() - interval '4 hours' then
    return new;
  end if;

  begin
    if not (public.hit_rate_limit('playing:' || new.id, 6, 3600) ->> 'allowed')::boolean then
      return new;
    end if;
    select title into game_title from public.games where id = new.current_game_id;

    for friend in
      select case when f.requester_id = new.id then f.addressee_id else f.requester_id end
      from public.friendships f
      where f.status = 'accepted' and new.id in (f.requester_id, f.addressee_id)
    loop
      insert into public.push_throttle (user_id, key)
      values (friend, 'playing:' || new.id || ':' || new.current_game_id)
      on conflict (user_id, key) do update set sent_at = now()
      where public.push_throttle.sent_at < now() - interval '1 hour';

      if found then
        perform public.send_push(
          friend, '¡A jugar!', new.alias || ' está jugando a ' || game_title,
          jsonb_build_object('type', 'friend_playing', 'from', new.id),
          jsonb_build_object('channelId', 'friends',
                             'tag', 'playing-' || new.id, 'threadId', 'friends'));
      end if;
    end loop;
  exception when others then
    -- un fallo del aviso nunca debe impedir guardar a qué se juega
    raise warning 'notify_playing: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists on_started_playing on public.profiles;
create trigger on_started_playing
  after update of current_game_id, playing_since on public.profiles
  for each row execute function public.notify_playing();

-- ---------- RECOMPENSA DIARIA (RACHA) ----------
-- Día 1 = 10 GP, día 2 = 20... día 7 = 70. Tras el día 7 vuelve a empezar en 10 GP.
-- Si se salta un día, también vuelve a empezar. El paso (10) se cambia en gp_rules, fila 'daily'.
create table if not exists public.daily_streaks (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  streak     int not null check (streak > 0),  -- día del ciclo: de 1 a 7
  last_claim date not null  -- día local del jugador
);

-- p_utc_offset = minutos de diferencia del teléfono con UTC. El día lo calcula el
-- servidor (cambiar el reloj no sirve) y solo puede avanzar, nunca repetirse.
create or replace function public.daily_reward(p_utc_offset int default 0, p_claim boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := auth.uid();
  today  date := ((now() at time zone 'utc')
                  + make_interval(mins => least(greatest(coalesce(p_utc_offset, 0), -720), 840)))::date;
  step   int := coalesce((select points from public.gp_rules where code = 'daily'), 10);
  span   constant int := 7;  -- días que dura la racha antes de volver a empezar
  saved  public.daily_streaks%rowtype;
  days   int := 0;  -- día del ciclo que sigue vivo (0 = ninguno)
  can    boolean;
  earned int := 0;
begin
  perform public.assert_session();
  -- dos pulsaciones a la vez se atienden de una en una
  perform 1 from public.profiles where id = me for update;
  if not found then
    raise exception 'Perfil no encontrado';
  end if;

  select * into saved from public.daily_streaks where user_id = me;
  if saved.last_claim >= today - 1 then
    -- rachas guardadas antes del ciclo de 7 días: se reducen a su día dentro del ciclo
    days := (saved.streak - 1) % span + 1;
  end if;
  can := saved.last_claim is null or saved.last_claim < today;

  if p_claim and can then
    days := case when days >= span then 1 else days + 1 end;
    insert into public.daily_streaks (user_id, streak, last_claim) values (me, days, today)
    on conflict (user_id) do update set streak = excluded.streak, last_claim = excluded.last_claim;

    insert into public.gp_transactions (user_id, code, ref, points)
    values (me, 'daily', today::text, days * step)
    on conflict do nothing
    returning points into earned;
    update public.profiles set gp = gp + coalesce(earned, 0) where id = me;
    can := false;
  end if;

  return jsonb_build_object(
    'streak', days,
    'can_claim', can,
    'next_points', (days % span + 1) * step,  -- tras el día 7 vuelve a ser 1 * step
    'step', step,
    'cycle', span,
    'claimed', coalesce(earned, 0),
    'gp', (select gp from public.profiles where id = me)
  );
end;
$$;

-- ---------- SUSCRIPCIÓN PRO PLAYER Y RANKING ----------
-- Se paga con GP y dura 30 días. Ventajas: avatares premium (los que empiezan por 'pro-'),
-- insignia en el avatar, alias cada 15 días, salir primero en las búsquedas y el ranking.

create or replace function public.has_pro(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select pro_until > now() from public.profiles where id = p_user), false);
$$;

-- Los avatares premium solo los puede elegir un PRO
create or replace function public.guard_avatar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = new.id and new.avatar_icon like 'pro-%' and not coalesce(new.pro_until > now(), false) then
    raise exception 'pro_required' using errcode = 'NX005';
  end if;
  return new;
end;
$$;

drop trigger if exists on_avatar_change on public.profiles;
create trigger on_avatar_change
  before update of avatar_icon on public.profiles
  for each row when (old.avatar_icon is distinct from new.avatar_icon) execute function public.guard_avatar();

-- Devuelve { result: 'ok' | 'not_enough' | 'too_early', gp, pro_until }.
-- Se puede renovar cuando quedan 7 días o menos (así dos pulsaciones no cobran dos veces).
create or replace function public.buy_pro()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := auth.uid();
  price  int := public.pro_price();
  p      public.profiles;
  result text := 'ok';
begin
  perform public.assert_session();
  select * into p from public.profiles where id = me for update;
  if not found then
    raise exception 'Perfil no encontrado';
  end if;

  if p.pro_until > now() + interval '7 days' then
    result := 'too_early';
  elsif p.gp < price then
    result := 'not_enough';
  else
    update public.profiles
    set gp = gp - price, pro_until = greatest(now(), pro_until) + interval '30 days'
    where id = me
    returning * into p;
    -- el cobro queda en el historial de GP (en negativo)
    insert into public.gp_transactions (user_id, code, ref, points)
    values (me, 'pro', p.pro_until::text, -price);
  end if;

  return jsonb_build_object('result', result, 'gp', p.gp, 'pro_until', p.pro_until);
end;
$$;

-- Solo para PRO: los demás reciben un error y ningún dato. Ordena a los PRO por los GP
-- que han ganado en total (gastarlos no hace bajar de puesto).
create or replace function public.player_ranking()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me      uuid := auth.uid();
  ranking jsonb;
begin
  perform public.assert_session();
  if me is null or not public.has_pro(me) then
    raise exception 'pro_required' using errcode = 'NX006';
  end if;

  with ranked as (
    select s.id, s.alias, s.avatar_icon, s.avatar_color, s.platform, s.country, s.pro_until, s.is_online, t.points,
           row_number() over (order by t.points desc, s.alias) as place
    from public.player_status s  -- ya excluye a quienes tienen un bloqueo contigo
    cross join lateral (
      select coalesce(sum(g.points), 0)::int as points
      from public.gp_transactions g where g.user_id = s.id and g.points > 0
    ) t
    where s.is_pro
  )
  select jsonb_build_object(
    'top', (select coalesce(jsonb_agg(to_jsonb(r) order by r.place), '[]') from ranked r where r.place <= 20),
    'me', (select to_jsonb(r) from ranked r where r.id = me)
  ) into ranking;
  return ranking;
end;
$$;

-- ---------- INVITAR A UN AMIGO A JUGAR ----------
-- Desde la pantalla de un juego, mientras se está jugando a él. La invitación llega como un
-- mensaje de chat (con su aviso push). Límites: 1 invitación por amigo cada 10 minutos
-- y 20 por hora en total.
create or replace function public.invite_to_game(p_friend uuid, p_game uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me         uuid := auth.uid();
  game_title text;
begin
  perform public.assert_session();
  if me is null or p_friend is null or me = p_friend or not public.are_friends(me, p_friend) then
    raise exception 'Solo puedes invitar a tus amigos';
  end if;

  select g.title into game_title
  from public.profiles p join public.games g on g.id = p.current_game_id
  where p.id = me and p.current_game_id = p_game and p.playing_since > now() - interval '4 hours';
  if not found then
    raise exception 'Primero indica que estás jugando a este juego';
  end if;

  if not (public.hit_rate_limit('invite:' || me, 20, 3600) ->> 'allowed')::boolean
     or not (public.hit_rate_limit('invite:' || me || ':' || p_friend, 1, 600) ->> 'allowed')::boolean then
    raise exception 'rate_limited' using errcode = 'NX003';
  end if;

  insert into public.messages (sender_id, receiver_id, content)
  values (me, p_friend, '🎮 ¡Te invito a jugar a ' || game_title || '!');
end;
$$;

-- ---------- BLOQUEAR, REPORTAR Y ELIMINAR LA CUENTA ----------

-- Deja de ser amigo y, mientras dure el bloqueo, ninguno ve al otro ni puede escribirle.
-- El historial no se borra: quien bloquea deja de descargarlo.
create or replace function public.block_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.assert_session();
  if me is null or p_user is null or me = p_user then
    raise exception 'No se puede bloquear';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, p_user) on conflict do nothing;
  delete from public.friendships
  where least(requester_id, addressee_id) = least(me, p_user)
    and greatest(requester_id, addressee_id) = greatest(me, p_user);
end;
$$;

create or replace function public.unblock_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.assert_session();
  delete from public.blocks where blocker_id = me and blocked_id = p_user;
  if found then
    -- se marcan como cambiados para que la app vuelva a descargar el chat
    update public.messages set updated_at = now()
    where least(sender_id, receiver_id) = least(me, p_user)
      and greatest(sender_id, receiver_id) = greatest(me, p_user);
  end if;
end;
$$;

-- Devuelve 'ok' o 'rate_limited' (10 reportes por hora)
create or replace function public.report_user(p_user uuid, p_reason text, p_details text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := auth.uid();
  who text;
begin
  perform public.assert_session();
  if me is null or me = p_user then
    raise exception 'Reporte no válido';
  end if;
  select alias into who from public.profiles where id = p_user;
  if not found then
    raise exception 'Reporte no válido';
  end if;
  if not (public.hit_rate_limit('report:' || me, 10, 3600) ->> 'allowed')::boolean then
    return 'rate_limited';
  end if;

  insert into public.reports (reporter_id, reported_id, reported_alias, reason, details, messages)
  values (me, p_user, who, p_reason, left(btrim(coalesce(p_details, '')), 500), (
    select coalesce(jsonb_agg(jsonb_build_object('from', x.sender_id, 'content', x.content, 'at', x.created_at)
                              order by x.id), '[]')
    from (
      select m.id, m.sender_id, m.content, m.created_at from public.messages m
      where least(m.sender_id, m.receiver_id) = least(me, p_user)
        and greatest(m.sender_id, m.receiver_id) = greatest(me, p_user)
      order by m.id desc limit 30
    ) x
  ));
  return 'ok';
end;
$$;

-- Borra la cuenta y, en cascada, perfil, amigos, mensajes, GP, cuentas enlazadas y sesiones.
-- Pide la contraseña. Devuelve 'ok', 'wrong_password' o 'rate_limited' (en lugar de un error,
-- para que los intentos fallidos queden contados).
create or replace function public.delete_account(p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := auth.uid();
  mail text;
  hash text;
begin
  perform public.assert_session();
  if me is null then
    raise exception 'Sesión no válida';
  end if;
  if not (public.hit_rate_limit('delete:' || me, 5, 900) ->> 'allowed')::boolean then
    return 'rate_limited';
  end if;

  select lower(email), encrypted_password into mail, hash from auth.users where id = me;
  if coalesce(hash, '') = '' or hash <> extensions.crypt(coalesce(p_password, ''), hash) then
    return 'wrong_password';
  end if;

  -- datos que no se borran en cascada
  delete from public.email_requests where user_id = me or lower(email) = mail;
  delete from public.rate_limits
  where position(me::text in key) > 0 or right(key, length(mail) + 1) = ':' || mail;
  update public.ads set user_views = array_remove(user_views, me) where me = any (user_views);

  delete from auth.users where id = me;
  return 'ok';
end;
$$;

-- ---------- ANUNCIOS ----------
-- Los crea solo el administrador desde Supabase (Table Editor > ads).
-- Se muestran cada vez que se abre la app, entre date_start y date_end.
create table if not exists public.ads (
  id         bigint generated by default as identity primary key,
  image      text not null default '',      -- dirección de la imagen (https://...)
  body       text not null default '',      -- texto del anuncio
  time       int not null default 6,        -- segundos en pantalla (1 a 15)
  user_views uuid[] not null default '{}',  -- quiénes lo han visto (lo rellena la app)
  date_start timestamptz not null default now(),
  date_end   timestamptz not null default now() + interval '7 days',
  check (image <> '' or body <> ''),
  check (date_end > date_start)
);

-- Máximo 15 s: no se pueden cerrar y las tiendas no admiten más (recorta los que ya hubiera)
alter table public.ads drop constraint if exists ads_time_check;
update public.ads set time = 15 where time > 15;
alter table public.ads add constraint ads_time_check check (time between 1 and 15);

-- La app no puede leer la tabla: así nadie ve quién más vio un anuncio
create or replace function public.active_ads()
returns table (id bigint, image text, body text, "time" int)
language sql stable security definer set search_path = '' as $$
  select a.id, a.image, a.body, a.time
  from public.ads a
  where auth.uid() is not null and now() >= a.date_start and now() < a.date_end
    and not public.has_pro(auth.uid())  -- los PRO Player no ven anuncios
  order by a.date_start, a.id;
$$;

create or replace function public.mark_ad_viewed(p_id bigint)
returns void language sql security definer set search_path = '' as $$
  update public.ads set user_views = array_append(user_views, auth.uid())
  where id = p_id and auth.uid() is not null and not (auth.uid() = any (user_views))
    and now() >= date_start and now() < date_end;
$$;

-- Carpeta pública para las imágenes de los anuncios (Storage > ads)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('ads', 'ads', true)
    on conflict (id) do nothing;
  end if;
end $$;

-- ---------- SEGURIDAD (RLS) ----------

alter table public.games           enable row level security;
alter table public.profiles        enable row level security;
alter table public.friendships     enable row level security;
alter table public.messages        enable row level security;
alter table public.linked_accounts enable row level security;
alter table public.push_tokens     enable row level security;
alter table public.gp_rules        enable row level security;
alter table public.gp_transactions enable row level security;
alter table public.push_requests   enable row level security;
alter table public.push_throttle   enable row level security;
alter table public.daily_streaks   enable row level security;
alter table public.ads             enable row level security;
alter table public.device_sessions enable row level security;
alter table public.rate_limits     enable row level security;
alter table public.email_requests  enable row level security;
alter table public.blocks          enable row level security;
alter table public.reports         enable row level security;
alter table public.alias_history   enable row level security;
alter table public.notifications   enable row level security;

-- Tablas internas: la app no puede tocarlas
revoke all on public.push_requests, public.push_throttle, public.daily_streaks, public.ads,
  public.device_sessions, public.rate_limits, public.email_requests, public.blocks, public.reports,
  public.alias_history
  from anon, authenticated;
grant all on public.daily_streaks, public.ads, public.device_sessions, public.rate_limits,
  public.email_requests, public.blocks, public.reports, public.alias_history to service_role;

grant usage on schema public to anon, authenticated, service_role;

revoke all on public.games, public.profiles, public.friendships, public.messages,
  public.linked_accounts, public.push_tokens, public.player_status,
  public.gp_rules, public.gp_transactions
  from anon, authenticated;

grant all on public.games, public.profiles, public.friendships, public.messages,
  public.linked_accounts, public.push_tokens, public.player_status,
  public.gp_rules, public.gp_transactions
  to service_role;

grant select on public.games, public.player_status to authenticated;
grant select on public.gp_rules, public.gp_transactions to authenticated;
grant select, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select on public.messages to authenticated;
grant insert (sender_id, receiver_id, content, client_id) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select, delete on public.linked_accounts to authenticated;

-- cada uno ve y borra solo las suyas (la app las escucha en tiempo real); las escribe el servidor
revoke all on public.notifications from anon, authenticated;
grant all on public.notifications to service_role;
grant select, delete on public.notifications to authenticated;
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid() and (select public.session_active()));

drop policy if exists gp_rules_read on public.gp_rules;
create policy gp_rules_read on public.gp_rules for select to authenticated using (true);

drop policy if exists gp_own on public.gp_transactions;
create policy gp_own on public.gp_transactions for select to authenticated using (user_id = auth.uid());

drop policy if exists games_read on public.games;
create policy games_read on public.games for select to authenticated using (true);

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (true);

drop policy if exists profiles_update_own on public.profiles;

drop policy if exists friendships_read on public.friendships;
create policy friendships_read on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));

drop policy if exists friendships_accept on public.friendships;
create policy friendships_accept on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and (select public.session_active()))
  with check (addressee_id = auth.uid() and status = 'accepted');

drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id) and (select public.session_active()));

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (auth.uid() in (sender_id, receiver_id));

drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.are_friends(sender_id, receiver_id) and (select public.session_active()));

drop policy if exists messages_mark_read on public.messages;
create policy messages_mark_read on public.messages for update to authenticated
  using (receiver_id = auth.uid() and (select public.session_active())) with check (receiver_id = auth.uid());

drop policy if exists linked_read on public.linked_accounts;
create policy linked_read on public.linked_accounts for select to authenticated using (true);

drop policy if exists linked_insert on public.linked_accounts;
drop policy if exists linked_update on public.linked_accounts;

drop policy if exists linked_delete on public.linked_accounts;
create policy linked_delete on public.linked_accounts for delete to authenticated
  using (user_id = auth.uid() and (select public.session_active()));

-- Permisos de ejecución: se cierran todos y se abren solo los necesarios
revoke execute on function
  public.handle_new_user(), public.alias_available(text), public.heartbeat(), public.go_offline(),
  public.set_playing(uuid), public.game_player_counts(), public.send_friend_request(uuid),
  public.are_friends(uuid, uuid), public.register_push_token(text),
  public.remove_push_token(text), public.send_push(uuid, text, text, jsonb, jsonb),
  public.clean_push_tokens(),
  public.notify_message(), public.notify_friend_request(), public.sync_profile(jsonb),
  public.award_gp(uuid, text, text, text), public.gp_on_link(), public.gp_on_friendship(),
  public.stamp_message(), public.mark_delivered(), public.edit_message(text, uuid, bigint),
  public.delete_message(uuid, bigint), public.pull_changes(timestamptz, jsonb, timestamptz, bigint),
  public.stamp_game(), public.stamp_player(), public.stamp_player_accounts(),
  public.daily_reward(int, boolean), public.active_ads(), public.mark_ad_viewed(bigint)
  from public, anon, authenticated;

grant execute on function public.alias_available(text) to anon, authenticated;
grant execute on function
  public.heartbeat(), public.go_offline(), public.set_playing(uuid), public.game_player_counts(),
  public.send_friend_request(uuid), public.are_friends(uuid, uuid),
  public.register_push_token(text), public.sync_profile(jsonb), public.mark_delivered(),
  public.edit_message(text, uuid, bigint), public.delete_message(uuid, bigint),
  public.pull_changes(timestamptz, jsonb, timestamptz, bigint),
  public.daily_reward(int, boolean), public.active_ads(), public.mark_ad_viewed(bigint)
  to authenticated;
grant execute on function public.remove_push_token(text) to anon, authenticated;

-- Seguridad de la cuenta. Las funciones internas solo las usa el servidor (la función
-- nexo-auth, con la clave service_role) u otras funciones de esta base de datos.
revoke execute on function
  public.session_active(), public.assert_session(), public.activate_session(uuid, uuid),
  public.claim_session(boolean, uuid), public.security_status(), public.revoke_user_sessions(uuid),
  public.hit_rate_limit(text, int, int), public.find_auth_user(text),
  public.store_access_token(uuid, text, text, int), public.consume_access_token(uuid, text, text),
  public.invite_to_game(uuid, uuid)
  from public, anon, authenticated;

-- session_active la evalúan las políticas de arriba con los permisos del jugador
grant execute on function
  public.session_active(), public.claim_session(boolean, uuid), public.security_status(),
  public.invite_to_game(uuid, uuid)
  to authenticated;
grant execute on function
  public.session_active(), public.assert_session(), public.activate_session(uuid, uuid),
  public.claim_session(boolean, uuid), public.security_status(), public.revoke_user_sessions(uuid),
  public.hit_rate_limit(text, int, int), public.find_auth_user(text),
  public.store_access_token(uuid, text, text, int), public.consume_access_token(uuid, text, text),
  public.invite_to_game(uuid, uuid)
  to service_role;

-- Bloqueos, reportes y borrado de la cuenta: solo con sesión iniciada
revoke execute on function
  public.block_user(uuid), public.unblock_user(uuid), public.blocked_users(),
  public.report_user(uuid, text, text), public.delete_account(text), public.change_alias(text),
  public.guard_alias(), public.log_alias(), public.notify_playing(),
  public.pro_price(), public.has_pro(uuid), public.guard_avatar(), public.buy_pro(), public.player_ranking()
  from public, anon, authenticated;
grant execute on function
  public.block_user(uuid), public.unblock_user(uuid),
  public.report_user(uuid, text, text), public.delete_account(text), public.change_alias(text),
  public.buy_pro(), public.player_ranking()
  to authenticated;

-- ---------- TIEMPO REAL ----------

do $$
declare
  t text;
begin
  foreach t in array array['messages', 'friendships', 'notifications'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- CATÁLOGO DE JUEGOS ----------
-- Para añadir más juegos: Table Editor > games.

insert into public.games
  (slug, title, genre, platforms, description, release_year, accent_color, steam_app_id, is_featured)
values
  ('elden-ring', 'Elden Ring', 'RPG de acción', '{PC,PlayStation,Xbox}', 'Explora las Tierras Intermedias y conviértete en el Señor del Círculo.', 2022, '#c9a227', 1245620, true),
  ('cyberpunk-2077', 'Cyberpunk 2077', 'RPG', '{PC,PlayStation,Xbox}', 'Sobrevive como mercenario en Night City.', 2020, '#facc15', 1091500, true),
  ('red-dead-redemption-2', 'Red Dead Redemption 2', 'Aventura', '{PC,PlayStation,Xbox}', 'El ocaso del salvaje oeste junto a la banda de Van der Linde.', 2019, '#dc2626', 1174180, true),
  ('gta-v', 'Grand Theft Auto V', 'Mundo abierto', '{PC,PlayStation,Xbox}', 'Tres criminales y una ciudad sin reglas: Los Santos.', 2015, '#16a34a', 271590, true),
  ('rocket-league', 'Rocket League', 'Deportes', '{PC,PlayStation,Xbox,Switch}', 'Fútbol con coches propulsados.', 2015, '#2563eb', 252950, true),
  ('apex-legends', 'Apex Legends', 'Battle royale', '{PC,PlayStation,Xbox,Switch}', 'Combate por escuadrones con leyendas únicas.', 2019, '#ef4444', 1172470, true),
  ('counter-strike-2', 'Counter-Strike 2', 'Shooter táctico', '{PC}', 'El shooter competitivo por equipos.', 2023, '#f59e0b', 730, false),
  ('dota-2', 'Dota 2', 'MOBA', '{PC}', 'Batallas estratégicas de cinco contra cinco.', 2013, '#b91c1c', 570, false),
  ('witcher-3', 'The Witcher 3: Wild Hunt', 'RPG', '{PC,PlayStation,Xbox,Switch}', 'Geralt de Rivia busca a Ciri en un mundo en guerra.', 2015, '#9ca3af', 292030, false),
  ('pubg', 'PUBG: Battlegrounds', 'Battle royale', '{PC,PlayStation,Xbox}', 'Cien jugadores, un superviviente.', 2017, '#eab308', 578080, false),
  ('rainbow-six-siege', 'Rainbow Six Siege', 'Shooter táctico', '{PC,PlayStation,Xbox}', 'Asalto y defensa con entornos destructibles.', 2015, '#64748b', 359550, false),
  ('destiny-2', 'Destiny 2', 'Shooter', '{PC,PlayStation,Xbox}', 'Defiende el sistema solar como Guardián.', 2017, '#38bdf8', 1085660, false),
  ('warframe', 'Warframe', 'Acción', '{PC,PlayStation,Xbox,Switch}', 'Ninjas espaciales en acción cooperativa.', 2013, '#06b6d4', 230410, false),
  ('rust', 'Rust', 'Supervivencia', '{PC,PlayStation,Xbox}', 'Recolecta, construye y sobrevive.', 2018, '#ea580c', 252490, false),
  ('valheim', 'Valheim', 'Supervivencia', '{PC,Xbox}', 'Supervivencia vikinga cooperativa.', 2021, '#0ea5e9', 892970, false),
  ('terraria', 'Terraria', 'Aventura', '{PC,PlayStation,Xbox,Switch,Móvil}', 'Cava, lucha, explora y construye.', 2011, '#22c55e', 105600, false),
  ('stardew-valley', 'Stardew Valley', 'Simulación', '{PC,PlayStation,Xbox,Switch,Móvil}', 'Tu propia granja y una nueva vida.', 2016, '#84cc16', 413150, false),
  ('hollow-knight', 'Hollow Knight', 'Metroidvania', '{PC,PlayStation,Xbox,Switch}', 'Desciende a las ruinas de Hallownest.', 2017, '#93c5fd', 367520, false),
  -- Sin imagen: la app dibuja una portada con el color del juego
  ('call-of-duty-warzone', 'Call of Duty: Warzone', 'Battle royale', '{PC,PlayStation,Xbox}', 'El battle royale de Call of Duty.', 2020, '#84cc16', 1962663, true),
  ('arc-raiders', 'ARC Raiders', 'Shooter de extracción', '{PC,PlayStation,Xbox}', 'Saquea la superficie y escapa de las máquinas.', 2025, '#f97316', 1808500, true),
  ('battlefield-6', 'Battlefield 6', 'Shooter', '{PC,PlayStation,Xbox}', 'Guerra a gran escala con vehículos y entornos destructibles.', 2025, '#f59e0b', 2807960, true),
  ('helldivers-2', 'Helldivers II', 'Shooter cooperativo', '{PC,PlayStation,Xbox}', 'Extiende la democracia gestionada junto a tu escuadrón.', 2024, '#fde047', 553850, true),
  ('marvel-rivals', 'Marvel Rivals', 'Shooter de héroes', '{PC,PlayStation,Xbox}', 'Combates por equipos con superhéroes y villanos.', 2024, '#ef4444', 2767030, true),
  ('the-finals', 'THE FINALS', 'Shooter', '{PC,PlayStation,Xbox}', 'Concursos de combate en escenarios que se derrumban.', 2023, '#e11d48', 2073850, false),
  ('delta-force', 'Delta Force', 'Shooter táctico', '{PC,PlayStation,Xbox,Móvil}', 'Operaciones tácticas y extracción.', 2024, '#22c55e', 2507950, false),
  ('overwatch', 'Overwatch', 'Shooter de héroes', '{PC,PlayStation,Xbox,Switch}', 'Héroes con habilidades únicas en equipos.', 2016, '#fb923c', 2357570, false),
  ('baldurs-gate-3', 'Baldur''s Gate 3', 'RPG', '{PC,PlayStation,Xbox}', 'Una aventura por turnos donde cada decisión pesa.', 2023, '#7c3aed', 1086940, false),
  ('monster-hunter-wilds', 'Monster Hunter Wilds', 'Acción', '{PC,PlayStation,Xbox}', 'Caza criaturas colosales en un mundo vivo.', 2025, '#d97706', 2246340, false),
  ('black-myth-wukong', 'Black Myth: Wukong', 'RPG de acción', '{PC,PlayStation,Xbox}', 'El Rey Mono y la mitología china.', 2024, '#ca8a04', 2358720, false),
  ('path-of-exile-2', 'Path of Exile 2', 'RPG de acción', '{PC,PlayStation,Xbox}', 'Botín y builds sin límites.', 2024, '#b45309', 2694490, false),
  ('diablo-4', 'Diablo IV', 'RPG de acción', '{PC,PlayStation,Xbox}', 'Lilith ha vuelto a Santuario.', 2023, '#991b1b', 2344520, false),
  ('palworld', 'Palworld', 'Supervivencia', '{PC,PlayStation,Xbox}', 'Captura criaturas y construye tu base.', 2024, '#38bdf8', 1623730, false),
  ('sea-of-thieves', 'Sea of Thieves', 'Aventura', '{PC,PlayStation,Xbox}', 'Vive la vida pirata con tu tripulación.', 2018, '#0d9488', 1172620, false),
  ('dead-by-daylight', 'Dead by Daylight', 'Terror', '{PC,PlayStation,Xbox,Switch}', 'Un asesino contra cuatro supervivientes.', 2016, '#7f1d1d', 381210, false),
  ('deep-rock-galactic', 'Deep Rock Galactic', 'Shooter cooperativo', '{PC,PlayStation,Xbox}', 'Enanos mineros en cuevas alienígenas.', 2020, '#eab308', 548430, false),
  ('forza-horizon-5', 'Forza Horizon 5', 'Carreras', '{PC,PlayStation,Xbox}', 'Mundo abierto al volante en México.', 2021, '#db2777', 1551360, false),
  ('phasmophobia', 'Phasmophobia', 'Terror', '{PC,PlayStation,Xbox}', 'Investiga fantasmas en equipo.', 2020, '#475569', 739630, false),
  ('tekken-8', 'TEKKEN 8', 'Lucha', '{PC,PlayStation,Xbox}', 'El torneo del Puño de Hierro continúa.', 2024, '#2563eb', 1778820, false),
  ('borderlands-4', 'Borderlands 4', 'Shooter', '{PC,PlayStation,Xbox}', 'Armas sin fin y cooperativo.', 2025, '#facc15', 1285190, false),
  ('hades-2', 'Hades II', 'Roguelike', '{PC,Switch}', 'Abre camino contra el Titán del Tiempo.', 2025, '#10b981', 1145350, false),
  ('hollow-knight-silksong', 'Hollow Knight: Silksong', 'Metroidvania', '{PC,PlayStation,Xbox,Switch}', 'Hornet asciende por un reino nuevo.', 2025, '#be123c', 1030300, false),
  ('repo', 'R.E.P.O.', 'Terror cooperativo', '{PC}', 'Recupera objetos valiosos sin que te pillen.', 2025, '#f43f5e', 3241660, false),
  ('lethal-company', 'Lethal Company', 'Terror cooperativo', '{PC}', 'Recoge chatarra para cumplir la cuota.', 2023, '#dc2626', 1966720, false),
  ('among-us', 'Among Us', 'Fiesta', '{PC,PlayStation,Xbox,Switch,Móvil}', 'Descubre al impostor.', 2018, '#ef4444', 945360, false),
  ('ea-sports-fc-26', 'EA SPORTS FC 26', 'Deportes', '{PC,PlayStation,Xbox,Switch}', 'El fútbol de clubes y selecciones.', 2025, '#16a34a', null, false),
  ('valorant', 'VALORANT', 'Shooter táctico', '{PC,PlayStation,Xbox}', 'Agentes con habilidades en duelos por equipos.', 2020, '#fb7185', null, false),
  ('league-of-legends', 'League of Legends', 'MOBA', '{PC}', 'Cinco contra cinco en la Grieta del Invocador.', 2009, '#0ea5e9', null, false),
  ('roblox', 'Roblox', 'Sandbox', '{PC,PlayStation,Xbox,Móvil}', 'Millones de mundos creados por jugadores.', 2006, '#94a3b8', null, false),
  -- Sin imagen: la app dibuja una portada con el color del juego
  ('fortnite', 'Fortnite', 'Battle royale', '{PC,PlayStation,Xbox,Switch,Móvil}', 'Construye y sé el último en pie.', 2017, '#8b5cf6', null, false),
  ('minecraft', 'Minecraft', 'Sandbox', '{PC,PlayStation,Xbox,Switch,Móvil}', 'Un mundo de bloques para crear.', 2011, '#65a30d', null, false)
on conflict (slug) do nothing;

-- Portadas desde Steam en alta resolución: vertical de 600x900 y cabecera de 1920x620.
-- Solo cambia las vacías o las antiguas (pequeñas); respeta las que pongas a mano.
with steam as (
  select id, 'https://cdn.cloudflare.steamstatic.com/steam/apps/' || steam_app_id || '/' as base,
         -- la cabecera de estos dos casi no se ve sin logo: usan la imagen que lo lleva
         case when slug in ('path-of-exile-2', 'stardew-valley') then 'capsule_616x353.jpg'
              else 'library_hero.jpg' end as banner
  from public.games
  where steam_app_id is not null
)
update public.games g
set cover_url  = case when g.cover_url is null or g.cover_url = s.base || 'library_600x900.jpg'
                      then s.base || 'library_600x900_2x.jpg' else g.cover_url end,
    banner_url = case when g.banner_url is null or g.banner_url = s.base || 'header.jpg'
                      then s.base || s.banner else g.banner_url end
from steam s
where g.id = s.id;

-- Battlefield 6 no está en esas direcciones: Steam devuelve un rectángulo gris (sin dar error)
update public.games
set cover_url  = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2807960/5efba891507f611d94ef6685cc2af7cd0640f55d/library_capsule_2x.jpg',
    banner_url = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2807960/7165682cb6055d92bd2aafd940edbe70cb33ff6b/library_hero.jpg'
where slug = 'battlefield-6'
  and (cover_url like 'https://cdn.cloudflare.steamstatic.com/%'
       or banner_url = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2807960/c12d12ce3c7d217398d3fcad77427bfc9d57c570/header.jpg');
