-- ============================================================
-- Nexo Gamer · ELIMINAR LOS USUARIOS DE PRUEBA
-- Ejecuta en: Supabase > SQL Editor > Run
--
-- Borra solo las cuentas creadas por test_users_supabase.sql, es decir, las que tienen
-- el correo usuarioN@test.nexogamer.dev. No toca a ningún otro usuario.
--
-- Al borrar la cuenta se borran en cascada: su identidad y sesiones, su perfil, amistades,
-- mensajes (también los que tengan con cuentas reales), cuentas enlazadas, GP, rachas,
-- tokens push y sesión activa.
-- ============================================================

begin;

-- Antes: cuántas cuentas de prueba hay
select count(*) as usuarios_de_prueba_antes
from auth.users
where email ~ '^usuario[0-9]+@test\.nexogamer\.dev$';

-- Registro de correos intentados para esas direcciones (no cuelga de la cuenta)
delete from public.email_requests
where email ~* '^usuario[0-9]+@test\.nexogamer\.dev$';

-- Límites de peticiones que guardaron esas direcciones en su clave
delete from public.rate_limits
where key ~* '^(mail|verify)[a-z0-9_-]*:.*usuario[0-9]+@test\.nexogamer\.dev';

-- Las cuentas (y, en cascada, todo lo suyo)
delete from auth.users
where email ~ '^usuario[0-9]+@test\.nexogamer\.dev$';

commit;

-- Después: debe salir 0 en todo
select
  (select count(*) from auth.users where email ~ '^usuario[0-9]+@test\.nexogamer\.dev$') as cuentas,
  (select count(*) from public.profiles where alias ~ '^usuario[0-9]+$')               as perfiles,
  (select count(*) from public.email_requests where email ~* '^usuario[0-9]+@test\.nexogamer\.dev$') as correos_registrados;
