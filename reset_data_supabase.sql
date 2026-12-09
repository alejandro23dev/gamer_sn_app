-- ============================================================
-- Nexo Gamer · BORRAR TODOS LOS DATOS
-- Ejecuta en: Supabase > SQL Editor > Run
--
-- ¡IRREVERSIBLE! Deja la base de datos vacía pero con su estructura intacta:
--   · todas las cuentas (auth.users) y sus sesiones
--   · todas las tablas de public: perfiles, amigos, mensajes, GP, rachas,
--     tokens de notificaciones, sesiones activas, rate_limits, email_requests,
--     anuncios, y también el catálogo de juegos y las reglas de GP
--
-- Después, para recuperar el catálogo de juegos y las reglas de GP, vuelve a
-- ejecutar db.sql (se puede repetir sin problema).
-- No toca los archivos del Storage (p. ej. imágenes de anuncios): bórralos desde Storage.
-- ============================================================

-- 1) Cuentas. Al borrar un usuario se borran en cascada su perfil, amigos, mensajes,
--    cuentas enlazadas, GP, rachas, tokens push y sesión activa.
delete from auth.users;

-- 2) El resto de tablas de public (incluye las que se añadan en el futuro) y los
--    contadores de ids (los identificadores vuelven a empezar en 1).
do $$
declare
  tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ')
  into tables
  from pg_tables
  where schemaname = 'public';

  if tables is not null then
    execute 'truncate table ' || tables || ' restart identity cascade';
  end if;
end $$;
