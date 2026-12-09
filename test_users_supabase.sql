-- ============================================================
-- Nexo Gamer · 100 USUARIOS DE PRUEBA
-- Ejecuta en: Supabase > SQL Editor > Run (después de db.sql)
--
-- Crea usuario1 ... usuario100, todos con el correo YA VERIFICADO (no se envía
-- ningún email) y datos variados para probar la app con volumen real:
--   · auth.users + identidad de correo   -> pueden iniciar sesión de verdad
--   · profiles: avatar, color, frase, país, idiomas, plataforma, privacidad,
--     juego actual, favoritos, última conexión
--   · friendships: ~4 amigos por usuario y algunas solicitudes pendientes
--   · messages: conversaciones entre amigos (leídos y sin leer)
--   · linked_accounts: Steam / Xbox / PSN en parte de ellos
--   · daily_streaks + gp_transactions: rachas de 1 a 7 días y GP coherentes
--
--   Correo:      usuario1@test.nexogamer.dev ... usuario100@test.nexogamer.dev
--   Contraseña:  Test1234!   (la misma para todos)
--
-- Se puede ejecutar más de una vez: no duplica usuarios, amistades ni conversaciones.
-- Necesita que el catálogo de juegos (db.sql) esté cargado para el juego actual y los favoritos.
-- Si algún alias usuarioN ya lo usa una cuenta real, el script falla y no cambia nada.
--
-- "En línea" dura solo 90 s tras la última conexión: para volver a ver a una parte de ellos
-- conectados, ejecuta el bloque "REFRESCAR PRESENCIA" del final.
-- Para borrarlos, ejecuta el bloque "BORRAR" del final (también comentado).
-- ============================================================

begin;

-- Los avisos push de estos mensajes y solicitudes no tienen a quién llegar: se apagan mientras se cargan
alter table public.messages    disable trigger on_message_created;
alter table public.friendships disable trigger on_friend_request;

-- ---------- 1) CUENTAS (correo verificado a la fuerza) ----------

with pw as (select extensions.crypt('Test1234!', extensions.gen_salt('bf')) as hash)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  md5('nexo-test-user-' || n)::uuid,
  'authenticated', 'authenticated',
  'usuario' || n || '@test.nexogamer.dev',
  pw.hash,
  now() - (n % 60) * interval '1 day',
  '{"provider":"email","providers":["email"]}'::jsonb,
  -- el alias y la plataforma los lee el disparador handle_new_user para crear el perfil
  jsonb_build_object(
    'alias', 'usuario' || n,
    'platform', (array['pc', 'playstation', 'xbox', 'switch', 'mobile'])[1 + n % 5]
  ),
  now() - (n % 60) * interval '1 day',
  now(),
  now() - (n % 7) * interval '1 hour',
  '', '', '', ''
from generate_series(1, 100) as gs(n)
cross join pw
where not exists (select 1 from auth.users u where u.email = 'usuario' || n || '@test.nexogamer.dev');

-- Identidad de correo: sin ella Supabase no deja iniciar sesión
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
  'email', now(), u.created_at, now()
from auth.users u
where u.email ~ '^usuario[0-9]+@test\.nexogamer\.dev$'
  and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');

-- Los usuarios de prueba (id y número) para el resto del script
create temp table _t on commit drop as
select id, substring(alias from 8)::int as n
from public.profiles
where alias ~ '^usuario[0-9]+$';

-- ---------- 2) PERFILES ----------

with g as (select coalesce(array_agg(id order by slug), '{}') as ids from public.games)
update public.profiles p
set
  avatar_icon = (array[
    'robot', 'ninja', 'astronaut', 'alien', 'wizard', 'knight', 'cat', 'fox', 'dragon', 'panda', 'ghost',
    'pirate', 'viking', 'streamer', 'frog', 'bear', 'bunny', 'owl', 'penguin', 'unicorn', 'skull', 'zombie',
    'vampire', 'hero', 'cowboy', 'samurai', 'pilot', 'hacker', 'dino', 'shark', 'octopus', 'elf', 'witch',
    'king', 'cyclops'
  ])[1 + (t.n * 7 + 3) % 35],
  avatar_color = (array['#6366f1', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea'])[1 + (t.n * 3) % 8],
  bio = (array[
    'Estoy en NexoGamer!',
    'Jugador de fines de semana. Siempre listo para una partida.',
    'Busco equipo para rankeds.',
    'Casual, pero me encanta ganar.',
    'Streamer en mis ratos libres.',
    'Si hay logros, los quiero todos.',
    'Escríbeme y jugamos algo.',
    'Más de 1000 horas y sigo aprendiendo.',
    'Cooperativo > competitivo.',
    'Solo juego de noche.'
  ])[1 + (t.n * 11) % 10],
  country = (array['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'US', 'BR', 'FR', 'DE'])[1 + (t.n * 13) % 10],
  lang_primary = (array['es', 'en', 'pt', 'fr', 'de', 'it'])[1 + (t.n * 5) % 6],
  lang_secondary = case when t.n % 3 = 0
    then (array['es', 'en', 'pt', 'fr', 'de', 'it'])[1 + ((t.n * 5) % 6 + 1 + t.n % 4) % 6]
    else '' end,
  show_online = t.n % 10 <> 0,
  -- a una parte se les ve en línea ahora mismo; al resto, conectados hace horas; algunos nunca
  last_seen = case
    when t.n % 20 = 0 then null
    when t.n % 3 = 0 then now() - (t.n % 60) * interval '1 second'
    else now() - (1 + t.n % 72) * interval '1 hour' end,
  current_game_id = case when t.n % 4 = 0
    then g.ids[1 + (t.n * 5) % greatest(cardinality(g.ids), 1)] end,
  playing_since = case when t.n % 4 = 0 then now() - (t.n % 200) * interval '1 minute' end,
  playing_source = case when t.n % 4 = 0 then 'manual' end,
  favorite_games = array(
    select x from (
      select g.ids[1 + (t.n * k) % greatest(cardinality(g.ids), 1)] as x from generate_series(1, t.n % 4) as gs(k)
    ) s where x is not null
  ),
  created_at = now() - (t.n % 60) * interval '1 day'
from _t t cross join g
where p.id = t.id;

-- ---------- 3) CUENTAS ENLAZADAS (el disparador reparte los GP) ----------

insert into public.linked_accounts (user_id, provider, external_id, external_name)
select id, 'steam', (100000000 + n * 7919)::text, 'Usuario' || n from _t where n % 10 < 7
union all
select id, 'xbox', 'Usuario' || n || 'XBL', 'Usuario' || n || 'XBL' from _t where n % 2 = 0
union all
select id, 'psn', 'usuario' || n || '_psn', 'usuario' || n || '_psn' from _t where n % 5 < 2
on conflict do nothing;

-- ---------- 4) AMISTADES (cada uno con los 1, 2, 3 y 7 siguientes) ----------

insert into public.friendships (requester_id, addressee_id, status, created_at)
select a.id, b.id,
       case when k = 7 and a.n % 3 = 0 then 'pending' else 'accepted' end,
       now() - ((a.n * k) % 40) * interval '1 day'
from _t a
cross join (values (1), (2), (3), (7)) as ks(k)
join _t b on b.n = ((a.n - 1 + k) % 100) + 1
on conflict do nothing;

-- ---------- 5) CONVERSACIONES entre amigos ----------
-- Entre 3 y 7 mensajes por pareja, repartidos en los últimos días. Casi todo leído;
-- en algunas parejas el último queda sin leer.

insert into public.messages (sender_id, receiver_id, content, created_at, delivered_at, read_at)
select
  case when i % 2 = 1 then f.requester_id else f.addressee_id end,
  case when i % 2 = 1 then f.addressee_id else f.requester_id end,
  (array[
    '¡Ey! ¿Qué tal?',
    '¿Jugamos algo esta noche?',
    'Dale, conéctate en 10 minutos',
    'Acabo de terminar una partida épica',
    '¿Tienes el nuevo parche?',
    'Me quedé sin batería, ahora vuelvo',
    'GG, buena partida',
    '¿Equipo para rankeds?',
    'Invítame cuando estés dentro',
    'Mañana juego desde temprano',
    'Qué buen clutch el de ayer',
    'Te mando mi código de amigo'
  ])[1 + (f.r + i * 3) % 12],
  x.ts,
  x.ts + interval '1 minute',
  case when i < f.m or f.r % 3 <> 0 then x.ts + interval '5 minutes' end
from (
  select fr.requester_id, fr.addressee_id,
         row_number() over (order by fr.id) as r,
         3 + (hashtext(fr.id::text) & 7) % 5 as m
  from public.friendships fr
  join _t a on a.id = fr.requester_id
  join _t b on b.id = fr.addressee_id
  where fr.status = 'accepted'
    and not exists (
      select 1 from public.messages ms
      where least(ms.sender_id, ms.receiver_id) = least(fr.requester_id, fr.addressee_id)
        and greatest(ms.sender_id, ms.receiver_id) = greatest(fr.requester_id, fr.addressee_id)
    )
) f
cross join lateral generate_series(1, f.m) as gs(i)
cross join lateral (select now() - ((f.m - i) * 7 + (f.r % 24)) * interval '1 hour' as ts) x;

-- ---------- 6) RACHAS DIARIAS y su historial de GP ----------

insert into public.daily_streaks (user_id, streak, last_claim)
select id, 1 + n % 7, current_date - (n % 2)
from _t
where n % 10 < 7
on conflict do nothing;

insert into public.gp_transactions (user_id, code, ref, points, created_at)
select s.user_id, 'daily', (s.last_claim - (s.streak - d))::text, d * 10, (s.last_claim - (s.streak - d))::timestamp
from public.daily_streaks s
join _t on _t.id = s.user_id
cross join lateral generate_series(1, s.streak) as gs(d)
on conflict do nothing;

-- Los GP de cada perfil = suma de su historial (enlaces + amigos + rachas)
update public.profiles p
set gp = coalesce((select sum(points) from public.gp_transactions where user_id = p.id), 0)
from _t
where p.id = _t.id;

alter table public.messages    enable trigger on_message_created;
alter table public.friendships enable trigger on_friend_request;

commit;

-- Comprobación rápida
select
  (select count(*) from public.profiles where alias ~ '^usuario[0-9]+$')          as usuarios,
  (select count(*) from public.friendships)                                       as amistades,
  (select count(*) from public.messages)                                          as mensajes,
  (select count(*) from public.linked_accounts)                                   as cuentas_enlazadas,
  (select count(*) from public.daily_streaks)                                     as rachas,
  (select count(*) from public.player_status where is_online)                     as en_linea_ahora;

-- ---------- REFRESCAR PRESENCIA (ejecutar suelto cuando quieras verlos en línea otra vez) ----------
-- update public.profiles
-- set last_seen = now() - (substring(alias from 8)::int % 60) * interval '1 second'
-- where alias ~ '^usuario[0-9]+$' and substring(alias from 8)::int % 3 = 0;

-- ---------- BORRAR LOS USUARIOS DE PRUEBA (y todo lo suyo, en cascada) ----------
-- delete from auth.users where email ~ '^usuario[0-9]+@test\.nexogamer\.dev$';
