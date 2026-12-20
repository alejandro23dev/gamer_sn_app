# Players

Red social de jugadores: amigos, chat en tiempo real, jugadores en línea, a qué juega cada uno y salas creadas por ellos.
Expo SDK 58 · TypeScript · NativeWind · Supabase.

## Puesta en marcha

1. **Base de datos:** en Supabase abre *SQL Editor*, pega todo [db.sql](database/db.sql) y pulsa *Run*.
2. **Credenciales:** en `.env` escribe los dos valores (*Project Settings > API Keys*):

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   La clave *anon* antigua también sirve. **Nunca** pongas aquí la clave secreta (`service_role`).
3. **Arrancar:** `npx expo start -c`, pulsa `s` y abre la app con Expo Go (versión para SDK 58).

4. **Correos y seguridad de la cuenta:** los códigos de acceso se envían con Resend desde una Edge Function.
   Sin ella no se puede registrar nadie: sigue los pasos de [Seguridad de la cuenta](#seguridad-de-la-cuenta).

## Plataforma principal

Cada jugador elige PC, PlayStation, Xbox, Switch o Móvil (al registrarse; quien ya tenía cuenta,
al abrir la app). Su icono genérico aparece junto al nombre y sirve de filtro en *Social > Buscar*.

## Alias y avatares

El alias es único (sin distinguir mayúsculas) y admite de 3 a 20 caracteres: letras (sin ñ ni tildes),
números, `_` y `.`.
No se suben fotos: cada jugador elige uno de los 35 personajes de [avatars.tsx](src/components/avatars.tsx)
y un color de fondo. Para añadir otro, dibújalo ahí y ponle nombre en la lista.

## Afiliados

Al registrarse se puede escribir (es opcional) el alias de quien te invitó. Esa persona ve la solicitud en
*Perfil > Afiliados* cuando la cuenta nueva verifica su correo, y la confirma o la rechaza. Se guarda en la
tabla `affiliates`, que la app solo toca con `my_affiliates` y `answer_affiliate`. Al confirmarla, los dos
ganan 100 GP (regla `affiliate`, se cambia desde el panel). Para activarlo:
ejecuta [db.sql](database/db.sql), después redespliega `nexo-auth` y por último publica la app.

## Seguridad de la cuenta

Todo pasa por la Edge Function [nexo-auth](supabase/functions/nexo-auth/index.ts): la clave de Resend y la
`service_role` solo viven allí, la app nunca las tiene.

### Puesta en marcha (una vez)

1. Vuelve a ejecutar [db.sql](database/db.sql) en el SQL Editor (es repetible).
2. En Supabase, *Authentication > Sign In / Providers*: deja **Confirm email activado** (así Supabase no
   deja entrar a nadie sin verificar) y **desactiva "Allow new users to sign up"**: las cuentas las crea
   la función, y así nadie puede saltarse el código llamando directamente a la API de Supabase.
3. Crea una cuenta en [Resend](https://resend.com), verifica tu dominio (sin dominio verificado solo envía a
   tu propio correo) y crea una API key.
4. Despliega la función con la [CLI de Supabase](https://supabase.com/docs/guides/cli):

   ```bash
   npx supabase login
   npx supabase link --project-ref TU-PROYECTO
   npx supabase secrets set RESEND_API_KEY=re_... RESEND_FROM="Players <no-reply@tudominio.com>" CODE_PEPPER=$(openssl rand -hex 32)
   npx supabase functions deploy nexo-auth --no-verify-jwt
   ```

   `--no-verify-jwt` es necesario: registrarse y recuperar la contraseña ocurren sin sesión, y las claves
   `sb_publishable_...` no son un JWT. La función valida por su cuenta la sesión en las acciones que la piden.
   Opcional: `RESEND_DAILY_LIMIT` (por defecto 100, el tope diario del plan gratuito de Resend).

### Qué hace

| Flujo | Cómo |
| --- | --- |
| **Verificar el correo** | Al registrarse se crea la cuenta sin verificar y llega un código de 6 dígitos. Sin él no se puede iniciar sesión. |
| **Recuperar la contraseña** | *¿Olvidaste tu contraseña?* → código por correo + contraseña nueva. Cierra todas las sesiones abiertas y avisa por correo. |
| **Verificación en dos pasos** | *Perfil > Seguridad*. Se activa y desactiva confirmando con un código por correo. Una vez activa, cada inicio de sesión pide otro. |
| **Cambiar contraseña** | *Perfil > Seguridad*, con la contraseña actual; después llega un correo de aviso. |

El código caduca a los 10 minutos, sirve una vez y se bloquea tras 5 fallos. En la base de datos solo se
guarda su huella, en `profiles.access_token`, y se borra al validarlo (o al caducar). Se vuelve a rellenar
cuando alguien con la verificación en dos pasos inicia sesión.

**El paso queda guardado en el teléfono** ([authStep.ts](src/lib/authStep.ts)): si alguien se registra y cierra
la app, al abrirla vuelve a la pantalla del código (también la espera para reenviarlo). Lo mismo con el segundo
paso del inicio de sesión: hasta que no se completa o se cancela, la app no se abre.

### Una sola sesión por cuenta

Al iniciar sesión en un dispositivo, el servidor lo deja como el único (`device_sessions`) y cierra los
demás. El que fue relevado se entera en cuanto hace cualquier petición (como mucho 30 s: el latido de
presencia), cierra la sesión y avisa. Quien tiene la verificación en dos pasos no echa a nadie hasta que
escribe el código: conocer la contraseña no basta para sacar al dueño.

### Límites y registro de correos

- `rate_limits` cuenta peticiones por clave y ventana (`hit_rate_limit` en db.sql, reutilizable desde cualquier
  función). La función aplica: 20 correos por IP y hora, 5 del mismo tipo por correo y hora, 60 s entre uno y
  otro, un tope diario global (el de Resend) y límites propios para comprobar códigos y crear cuentas.
  Cambia los números en `LIMITS`, arriba de [index.ts](supabase/functions/nexo-auth/index.ts).
- `email_requests` guarda **cada intento** de enviar un correo, salga o no (`sent`, `rate_limited`, `failed`,
  `ignored`) con correo, finalidad, IP y fecha. Por ejemplo, para ver quién más lo ha pedido hoy:

  ```sql
  select lower(email), purpose, count(*) from email_requests
  where created_at > now() - interval '1 day' group by 1, 2 order by 3 desc;
  ```

- Las invitaciones a salas también usan `rate_limits`.
- **Alias y correo libres al registrarse.** La acción `check_availability` de `nexo-auth` dice si un alias o un
  correo están libres. La pantalla de registro la llama solo cuando el valor tiene el formato correcto y el jugador
  sale del campo (barra de progreso con «Validando disponibilidad…», borde verde si está libre y rojo si no), y el botón *Registrarme* queda
  desactivado hasta que todo está lleno y ambos comprobados como libres. Límites por IP: 30 comprobaciones cada
  10 minutos y, de ellas, 10 de correo (`availIp` y `availEmail` en `LIMITS`); al pasarse devuelve
  `rate_limited` con los segundos de espera y la app reintenta sola cuando pasan. Un registro sin verificar cuenta
  como correo libre (el registro lo sustituye). La función SQL `alias_available` sigue existiendo para las
  versiones antiguas de la app, pero la actual ya no la usa; **requiere redesplegar `nexo-auth`**.

## Privacidad

En *Perfil > Seguridad* se puede desactivar *Mostrar en línea*: los demás te ven desconectado. Lo aplica la base de datos, que no permite leer los perfiles saltándose ese ajuste.
Supabase puede señalar la vista `player_status` como "security definer": es intencionado.

## Mensajes

- **Estados** en tus mensajes: reloj (pendiente), ✓ enviado, ✓✓ recibido y ✓✓ de color leído.
  Al tocar un mensaje tuyo se ve la hora de cada uno.
- **Recibido** significa que la app del otro jugador lo ha descargado. Con su app cerrada,
  la notificación puede llegar antes de que aparezca como recibido.
- **Editar y eliminar:** solo tus mensajes y durante la primera hora (lo comprueba el servidor,
  también para cambios hechos sin conexión). El chat indica *Editado* o *Se eliminó este mensaje*.

La frase de perfil por defecto es *Estoy en Players!*.

## Moderación y borrado de cuenta

Todo lo aplica la base de datos: hay que ejecutar la última versión de [db.sql](database/db.sql).

- **Bloquear** (perfil del jugador o botón de la bandera en el chat): dejan de ser amigos, no se ven en
  búsquedas ni listas y no pueden escribirse. A quien bloquea se le oculta el chat; al desbloquear
  (*Perfil > Seguridad*) lo recupera.
- **Reportar** hay de dos tipos, cada uno por su lado. No hay aviso automático: revísalos en el panel de
  administración, **Reportes** (*Jugadores* o *Salas*).
  - **A un jugador** (su perfil o la bandera del chat con un amigo): tabla `reports`, con el motivo y los últimos
    30 mensajes entre ambos.
  - **A una sala** (su pantalla o la bandera de su chat): tabla `room_reports`, con el motivo y los últimos 30
    mensajes del chat de la sala. Va contra la sala, no contra quien la administra.

  Los [términos de uso](legal/terminos.html) prometen
  revisarlos **en 24 horas** (Apple lo espera): el panel avisa de los que llevan más.
- **Filtro de lenguaje ofensivo**: la tabla `blocked_words` (palabras en minúscula y sin acentos) rechaza
  mensajes, ediciones, alias, frases de perfil y cuentas de juego enlazadas que las contengan, y la app
  le dice al usuario qué palabras fueron (`blocked_words_in` en `db.sql`). También las detecta escondidas:
  `M a r i c o n`, `m.a.r.i.c.o.n`, `m4r1c0n`, `f**k`, `p#ta`, `g*y` (símbolos por letras), mayúsculas, acentos y
  letras repetidas. Se amplía desde *Table Editor >
  blocked_words*. Ojo: `db.sql` vuelve a insertar la lista inicial cada vez que se ejecuta, así que
  si quitas una de esas palabras, bórrala también del `insert` de `db.sql`. Tras cambiar `db.sql`, redespliega
  `nexo-auth` (el registro también comprueba el alias).
- **Eliminar cuenta** (*Perfil > Seguridad*): pide la contraseña y borra la cuenta y sus datos. Los reportes
  se conservan sin el enlace a la cuenta borrada.

El alias solo se puede cambiar **una vez cada 30 días** (el elegido al registrarse no cuenta) y con conexión.
Lo aplica la base de datos. Todos los alias de cada jugador quedan en la tabla `alias_history`.

## Notificaciones

La pestaña de la campana muestra las 25 últimas: mensajes, solicitudes de amistad (recibidas y
aceptadas) y cuándo se ponen a jugar tus amigos. Las apunta `db.sql` al enviar cada aviso push, aunque el
teléfono no tenga los avisos activados, y se guardan en la copia local para verlas sin conexión. Varios
mensajes de un mismo chat ocupan una sola línea. Al mantener pulsada una se puede eliminar (o todas, con
el icono de la papelera); sin conexión se borra al volver.

Las notificaciones y los mensajes de chat **caducan a los 90 días**. `db.sql` programa con `pg_cron` un
borrado diario en Supabase (incluidos los mensajes de los chats de sala) y la app borra su copia local (`src/lib/retention.ts`). Si cambias el plazo,
cámbialo en los dos sitios y en la política de privacidad. La copia del chat de un reporte se conserva.

## PRO Player

Suscripción que se paga con GP desde **Perfil > Suscripción**. Dura 30 días y no se renueva sola; se puede
renovar cuando quedan 7 días o menos. El plan gratuito se llama **Player**.

- **Precio:** se cambia en el panel, página **PRO Player** (tabla `pro_plan`, una sola fila). El precio base es el
  automático (lo que da la racha diaria reclamada 30 días seguidos: con los valores actuales, **1150 GP**) o uno
  fijo, y encima un **descuento** de 0 a 95 %. El precio final se calcula solo (`pro_price()`, redondeado) y la app
  lo recibe al sincronizar: con descuento enseña el de antes tachado y la etiqueta `-20%`.
- **Regalar:** desde la ficha del jugador en el panel (*Usuarios*), con los días a regalar; se suman a lo que le
  quede (`admin_gift_pro`). Le llega una notificación push: *«El desarrollador de Players te regala PRO Player hasta
  el 19 de enero de 2027.»* (en inglés si su teléfono está en inglés). Con la app abierta no sale el push: la cuenta
  pasa a PRO al momento (tiempo real) y aparece una ventana con la fecha y el botón *Ver mis ventajas*. Si estaba
  fuera, la ventana sale una vez al volver a la app.

| Ventaja de PRO | Dónde se aplica |
|---|---|
| 10 avatares exclusivos (`pro-…`) | `db.sql` rechaza que los elija quien no es PRO |
| Alias cada 15 días en lugar de 30 | `db.sql` |
| Primero en las búsquedas | Social > Buscar y En línea |
| Pestaña Ranking (la del centro): el podio (3 primeros) y tu puesto | `db.sql` solo lo entrega a PRO; los demás la ven bloqueada |
| Ver y buscar las salas públicas de los demás | `list_rooms` y `room_visible`; *Otras Salas* sale con candado (salvo tus invitaciones) |
| Ver los próximos eventos de los demás | `my_events` (campo `others`, sin invitados); *Otros eventos* sale con candado |
| Sin anuncios | `db.sql` no se los entrega y la app no los pide |

El ranking ordena a los PRO por los GP ganados en total (gastarlos no baja puestos). Solo se ven los 3 primeros y,
al fondo, tu puesto, sin quienes van entre medias (`player_ranking` no los manda).

## Recorrido de bienvenida

La primera vez que se entra, la app explica cada pestaña en un paso (`src/components/Tour.tsx`, donde
están los textos). No se puede omitir: si se cierra a medias, continúa en el mismo paso. Se recuerda en el
teléfono y por cuenta; para volver a verlo hay que borrar los datos de la app o reinstalarla.

## Cuentas enlazadas

En el perfil cada jugador escribe su código de amigo de Steam (o el enlace de su perfil), su
gamertag de Xbox y su Online ID de PlayStation. No se verifican ni se importan amigos. No hay que
configurar nada en Supabase aparte de `db.sql`.

Cualquiera que visite su perfil ve esas cuentas y puede tocarlas (`src/lib/accounts.ts`):

| Cuenta | Al tocarla |
| --- | --- |
| PlayStation | Su perfil en PS App (o en el navegador) |
| Steam con código o enlace | Su perfil en la app de Steam (o en el navegador) |
| Steam solo con el nombre | Búsqueda de ese nombre en Steam: no es único |
| Xbox | Su perfil en xbox.com: la app de Xbox no admite enlaces a perfiles |

En el perfil, el icono junto al alias lo copia: como es único,
basta para encontrar al jugador en *Social > Buscar*. Cada cuenta enlazada tiene además un botón para copiarla.

## Política de privacidad y eliminación de cuenta

Google Play pide dos páginas públicas. Están en `legal/` y se publican con EAS Hosting:

```bash
npx eas-cli@latest deploy --export-dir legal --prod
```

| Dónde se pone | Dirección |
| --- | --- |
| Play Console > Contenido de la app > Política de privacidad | `https://nexo-gamer.expo.app/privacidad.html` |
| Play Console > Contenido de la app > Seguridad de los datos > URL para eliminar la cuenta | `https://nexo-gamer.expo.app/eliminar-cuenta.html` |

La app enlaza la política y los términos de uso (`terminos.html`, en español e inglés) desde el registro,
donde hay que aceptarlos, y desde *Perfil > Seguridad*: las direcciones están en
[src/lib/legal.ts](src/lib/legal.ts). Si cambia lo que la app recoge, actualiza las páginas.

## Publicar en la App Store (iOS)

Los textos de la ficha, las notas para el revisor y las respuestas de privacidad y edad están en
[store-assets/ficha_app_store.md](store-assets/ficha_app_store.md).

```bash
eas credentials                                   # una vez: certificado y perfil de distribución
eas build --platform ios --profile production
eas submit --platform ios
```

Cuando alguien pida por correo eliminar su cuenta (comprueba que escribe desde ese correo), ejecuta en el
SQL Editor, cambiando la dirección en las cuatro líneas:

```sql
delete from public.ad_views using auth.users u where ad_views.user_id = u.id and lower(u.email) = 'correo@ejemplo.com';
delete from public.email_requests where lower(email) = 'correo@ejemplo.com';
delete from public.rate_limits where key like '%:correo@ejemplo.com';
delete from auth.users where lower(email) = 'correo@ejemplo.com';
```

## Idiomas

La app usa el idioma del teléfono: español si está en español y, con cualquier otro, inglés.

- Los textos se escriben en español dentro de `tr('…')` y su traducción va en `src/lib/en.ts`. El
  typecheck falla si a un `tr()` le falta la traducción.
- Lo que se rellena va entre llaves: `tr('Racha de {days}', { days })`.
- Los géneros de las salas (`ROOM_GENRES` en `src/lib/rooms.ts`) se traducen en `en.ts`.
- Los avisos push salen en el idioma del teléfono que los recibe (`db.sql`) y los correos en el de la app
  que los pide (`nexo-auth`).

## Notificaciones push

| Aviso | Botones | Al tocarlo |
| --- | --- | --- |
| Mensaje nuevo | Responder | Abre el chat |
| Solicitud de amistad | Aceptar · Rechazar | Abre el perfil |
| Solicitud aceptada | | Abre el perfil |
| Un amigo se pone a jugar | | Abre el juego |

Los avisos de un mismo chat se agrupan, no suenan si ya estás en ese chat y se borran al leerlo.
Android tiene un canal para *Mensajes* y otro para *Amistades*, que se pueden silenciar por separado.

### Activarlas

No funcionan en la web, en emuladores ni en Expo Go en Android: hace falta un teléfono y una compilación
propia. Para desarrollar basta compilar **una vez** la compilación de desarrollo (perfil `development` de
`eas.json`): después los cambios de código se ven al momento con `npx expo start`, sin volver a compilar.
Solo hay que repetirla al añadir una librería nativa, cambiar `app.json` o subir de SDK.

1. Vuelve a ejecutar `db.sql` en Supabase (crea los disparadores que envían los avisos).
2. `npx eas-cli@latest init` (añade el `projectId` a `app.json`).
3. Solo Android, [credenciales FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/):
   - Crea un proyecto en Firebase y añade una app Android con el paquete `com.nexogamer.app`.
   - Guarda `google-services.json` en la raíz; `app.json` ya apunta a él (`android.googleServicesFile`).
     Puede subirse a git: no contiene claves privadas.
   - En Firebase genera una clave de cuenta de servicio y súbela con `npx eas-cli@latest credentials`.
     Esa clave **sí** es secreta: no la guardes en el proyecto.
4. Compila, instala la APK y arranca el servidor:

```bash
npx eas-cli@latest build --profile development --platform android
npx expo start        # abre la app instalada; con la tecla s se cambia a Expo Go
```

iOS necesita una cuenta de Apple Developer de pago.

Para probar hacen falta dos cuentas: envía desde una y deja la app de la otra en segundo plano.
Si no llega nada, revisa en el SQL Editor las respuestas de Expo:
`select * from net._http_response order by id desc limit 5;`

El icono de la app y el splash nativo también se ven solo en una compilación propia, no en Expo Go.

## Cómo funciona "en línea"

- **En línea:** se ve con unos auriculares puestos alrededor del avatar, del color de su fondo, igual para
  todos (PRO o no); desconectado no los lleva, y el aro de luz pasa a gris. Solo con la app abierta. Al salir de ella o cerrar sesión se quita al momento; si el
  teléfono no llega a avisar (sin batería, sin red), caduca a los 90 segundos.
- **Jugando a…:** lo que el jugador indica en la pantalla del juego. Se mantiene con la app cerrada y caduca a las 4 horas.
- **Última vez:** a quien está desconectado se le muestra «Visto hace…», salvo que tenga desactivado
  *Mostrar en línea*.

## Juegos

La pestaña **Juegos** enseña el catálogo (tabla `games`): nombre, género, año, plataformas, modo, crossplay y una
descripción propia. **No hay imágenes, tráiler ni compañía**: cada juego es una tarjeta con
su nombre ([GameCard](src/components/GameArt.tsx)) sobre un degradado que sale de su color y su nombre
([GameColors](src/components/GameColors.tsx)).

- **Categorías:** una fila por categoría, que se desliza en horizontal. Agrupan géneros parecidos (`CATEGORIES` en
  [games.ts](src/lib/games.ts)); un género que no esté en ninguna sale en *Otros juegos*. El buscador filtra las filas.
- **Estoy jugando:** al pulsarlo, tus amigos reciben el aviso *«Ana está jugando a Elden Ring»*. Cada amigo recibe
  como mucho uno por jugador cada 5 horas (`notify_playing` en `db.sql`). Con *Mostrar en línea* desactivado no se avisa.
- **Invitar a un amigo:** solo mientras juegas. Llega como un mensaje de chat con una tarjeta y el enlace
  `playersapp://game/<id>`. Límite: 1 por amigo y juego cada 10 minutos y 20 por hora, contando las de salas.
- **Dónde se ve:** en Inicio (*Amigos jugando*), en Juegos (primero los de tus amigos, en cada fila), en el perfil y en las listas.
- **Crear, editar o eliminar juegos:** en el panel de administración, página *Juegos*. `db.sql` solo carga el catálogo
  inicial si la tabla está vacía. Un género nuevo se añade en `GAME_GENRES` (panel), `CATEGORIES` y `en.ts`. `is_goty` marca el Juego del año (solo uno), con marco dorado.

Orden para publicarlo: primero ejecuta `db.sql` y después publica la app.

## Salas

Las crean los jugadores desde la pestaña **Salas**. Cada una tiene nombre, descripción, hasta 5 tipos de juegos,
colores de fondo, icono y privacidad: **pública** (la ven y entran los PRO, o quien llegue desde una promoción de
Inicio) o **privada** (solo con invitación del administrador). Quien la crea la administra: la configura, expulsa
miembros y la elimina.

- **Quién las ve:** en *Mis Salas*, las tuyas y en las que estás. *Otras Salas* muestra tus invitaciones y, si eres
  PRO, las públicas de los demás (también en la búsqueda). A quien no es PRO le sale con candado debajo de sus
  invitaciones. Si se acaba el PRO, sigue en las salas en las que ya estaba.

- **Precio:** crearla cuesta 100 GP y dura 30 días. Se cambia en `gp_rules`, fila `room` (o en el panel).
- **Renovar:** cuesta lo mismo y se puede cuando quedan 7 días o menos; los 30 días se suman a lo que quede.
- **Suspensión:** sin renovar queda suspendida 7 días (solo la ven su administrador y sus miembros). Al renovarla
  empieza un mes nuevo ese día; si no, se elimina sola (tarea `purge-expired-rooms` de `pg_cron`, cada hora).
- **Nombre único:** no puede haber dos salas con el mismo nombre; no cuentan mayúsculas ni espacios
  (`Sala 1`, `sala 1` y `sala1` son el mismo). Al ejecutar `db.sql`, si ya había repetidas, la más antigua
  conserva el nombre y a las demás se les añade un código.
- **Promoción:** en Inicio, *Salas* muestra las 5 salas con más GP, en orden y sin cifras; si
  ninguna ha puesto GP, no aparece. Inicio ya no lista las tuyas: están en Salas, pestaña *Mis Salas*. Quien administra una sala pública añade GP (50, 100 o 500 por pago) desde
  *Configurar sala > Promoción*, donde ve las 5 primeras con lo que ha puesto cada una y el puesto de la suya.
  Los GP se acumulan, no caducan ni se devuelven; a igualdad gana la que antes llegó. Las privadas y las
  suspendidas no salen (conservan lo acumulado).
- **Invitar:** desde la sala, a tus amigos. En las públicas puede hacerlo cualquier miembro. Llega como un mensaje
  de chat con la tarjeta de la sala y el enlace `playersapp://room/<id>`. Límite: 1 por amigo y sala cada 10
  minutos y 20 por hora.
- **Moderación:** el filtro de lenguaje se aplica al nombre, la descripción y el chat; la sala se puede reportar
  (ver *Moderación*) y desde el panel, **Salas**, se puede eliminar cualquiera.

La app no usa las tablas: todo pasa por las funciones de la sección *SALAS* de [db.sql](database/db.sql).

## Responder mensajes

En el chat, desliza un mensaje del otro hacia la derecha (o uno tuyo hacia la izquierda): aparece *Respondiendo a…* sobre la caja
de texto y el mensaje nuevo lleva la cita (`messages.reply_to` en `db.sql`). Tocar la cita lleva al mensaje original. En el chat está desactivado el gesto de volver atrás (`gestureEnabled: false`
en `_layout.tsx`): se sale con el botón de atrás.
Funciona sin conexión: si el mensaje citado aún no había salido, se cita por su `clientId` y se resuelve al enviar.
El servidor solo admite citas de la misma conversación (`check_reply_to`).

## Chat de sala

Cada sala tiene un chat solo para sus miembros (botón en la pantalla de la sala). Funciona como el de amigos:
respuestas, editar y borrar durante una hora, sin conexión, avisos push con *Responder* y no leídos en la pestaña
**Salas** y en cada tarjeta.

- Quien entra **no ve lo anterior**. Quien sale o es expulsado deja de verlo.
- ✓✓ es que ha llegado a **todos** los miembros, y de color que **todos** lo han leído; al tocar el mensaje se ve
  *n de total*.
- Entre dos jugadores bloqueados no se ven sus mensajes.
- Cada miembro puede **silenciar** la sala (campana en la sala o en su chat): no le llegan avisos push, ni
  entradas en la campana, ni contadores de no leídos. El chat sigue igual al abrirlo.
- Con la sala suspendida se puede leer, pero no escribir. Al eliminar la sala se borra su chat.
- Cada mensaje manda un aviso push a todos los demás miembros: en salas muy grandes habrá que limitarlo
  (`notify_room_message` en `db.sql`).

Está en la sección *CHAT DE SALA* de [db.sql](database/db.sql) (`room_messages`) y en `src/app/room-chat/`.

## Eventos

La pestaña **Eventos** (a la izquierda de la corona; Social pasó a su derecha) sirve para programar una partida a un juego:
título, juego (obligatorio; de entrada, al que estés jugando), color, día y hora (calendario propio, sin selectores nativos) y a qué amigos invitar. Cada invitado la
acepta o la rechaza desde la lista, desde el evento o desde los botones del aviso push, y puede cambiar de idea
hasta que empiece. El organizador puede editarlo, invitar a más amigos, quitar invitados o cancelarlo (avisa a
los invitados).

- **Recordatorio:** la tarea `event-reminders` (cada 10 minutos) avisa el día antes a quienes van y al
  organizador: *«En 23 horas arranca el evento «Título» de Alias»*. Una vez por persona; si cambia la fecha,
  se vuelve a avisar.
- **Precio:** crearlo cuesta 100 GP (regla `event` en *Reglas de GP* del panel). Editarlo es gratis; cancelarlo
  no devuelve los GP. El cobro queda en el historial de GP.
- **Límites:** entre 5 minutos y un año vista, 50 invitados por evento, 20 eventos por venir y 10 nuevos al día.
  Solo se invita a amigos.
- **Quién los ve:** en *Mis eventos*, los que organizas y a los que te han invitado. *Otros eventos* es de PRO: los
  50 próximos de los demás jugadores (sin bloqueos de por medio) con juego, fecha, organizador y cuántos van, pero
  sin los invitados; solo para mirar, para ir hay que pedir invitación. A quien no es PRO le sale con candado.
- **Juego retirado:** si se elimina del catálogo, el evento sigue sin juego y el organizador elige otro al
  editarlo.
- **Caducidad:** dejan de verse un día después de empezar y se borran a los dos días.

Está en la sección *EVENTOS* de [db.sql](database/db.sql) y en [src/lib/events.ts](src/lib/events.ts).

## Salas y juegos favoritos

La estrella de cada sala o juego lo marca como favorito. Los juegos salen en Inicio, en **Mis juegos favoritos** (sin
ninguno, el apartado no se enseña). Las salas favoritas salen primero en
las listas. Se guardan en la cuenta y solo los ve su dueño.

## Modo sin conexión

Las pantallas leen siempre de la copia del teléfono (SQLite), así que abren al instante.
La primera vez se descarga todo (perfiles de amigos y el historial de chats) y después
[pull.ts](src/lib/pull.ts) pide con una sola
llamada (`pull_changes`) únicamente lo que haya cambiado. Quién está en línea se consulta
aparte, cada 20 segundos. En web se usa el almacenamiento del navegador.

Los ajustes de la cuenta (privacidad, verificación en dos pasos y usuarios bloqueados) también se
guardan en el teléfono y llegan con esa misma llamada, así que se ven igual sin conexión.

Sin conexión puedes ver juegos, salas, amigos y chats guardados, cambiar alias, avatar, frase y
cuentas enlazadas, escribir mensajes y gestionar amistades. Al volver la conexión
se sube todo ([useSync](src/hooks/useSync.ts)).

- Si un dato cambió en los dos lados, **gana el cambio más reciente**, dato por dato.
- Si el alias elegido sin conexión ya está ocupado, se conserva el anterior y se avisa.
- Registrarse, iniciar sesión, la verificación por correo, las salas y sus invitaciones necesitan conexión.

## GAMER POINTS (GP)

Los otorga solo el servidor; la app no puede modificarlos. Los valores están en la tabla
`gp_rules`. Enlazar cada cuenta cuenta una vez, igual que cada amigo distinto.

Para premiar algo nuevo: añade una fila en `gp_rules` y llama a `award_gp` desde un trigger.

### Racha diaria

En Inicio, con conexión, se reclama una vez al día: 10 GP el primer día, 20 el segundo... hasta
70 el séptimo. Tras el día 7 la racha vuelve a empezar en 10 GP, igual que si se salta un día. El paso se
cambia en `gp_rules`, fila `daily`. El día lo calcula el servidor con la zona horaria del teléfono.

## Amigos y conversaciones: orden y anclados

En Social > Amigos (y en el resto de listas de amigos), primero salen los que están en línea y, después, quien se
conectó más recientemente; el nombre solo desempata. Con el botón de la chincheta puedes **anclar hasta 3 amigos**:
salen siempre arriba, en una sección «Anclados», estén o no en línea. Los anclados se guardan en el teléfono, por
cuenta (no viajan al servidor), y si dejas de ser amigo de alguien su sitio queda libre.
Lo mismo en la pestaña Mensajes: puedes **anclar hasta 3 conversaciones**, que salen arriba en «Anclados»; el resto
va de la más reciente a la más antigua.

## Anuncios

Solo los crea el administrador. Los PRO Player no los ven. Ocupan la pantalla completa y el usuario no
puede cerrarlos: se van al terminar su tiempo, de 15 segundos como máximo.

**Duran por visualizaciones, no por días.** Cada anuncio lleva un plan (`target_views`, 100 por defecto): no
se retira hasta que lo han visto ese número de jugadores **distintos**, ya sea en un día o en un mes. Solo el
administrador puede borrarlo antes. Al cumplirse, `completed_at` se rellena y deja de entregarse.

**Rotación.** Cada vez que se abre la app se enseña **un** anuncio (`active_video_ads`, `limit 1`). Se elige
primero uno que ese jugador aún no haya visto (los que hacen avanzar el plan) y, si ya los vio todos, el que
lleva más tiempo sin verse. Así, con varios activos, se van turnando.
**Un anuncio que el jugador acaba de ver no se le repite hasta pasada 1 hora**, para que los demás tengan
su oportunidad y no se le agobie con el mismo (con un solo anuncio activo, esa hora no ve ninguno).

**Quién ha visto qué.** La tabla `ad_views` guarda una fila por jugador y anuncio con las veces que lo ha
visto (`views`). La vista `ad_user_stats` resume por jugador cuántos anuncios distintos ha visto
(`ads_seen`) y cuántas veces en total (`total_views`); el panel lo muestra en la ficha de cada usuario.

Son **solo video, sin texto**. Se crean desde el panel de administración pegando el enlace del video, o en
*Table Editor > ads > Insert row*. Pueden llevar un enlace para iPhone y
otro para Android: tocar en cualquier parte del anuncio o en el botón **Visitar** abre el del teléfono; el anuncio
sigue ahí hasta terminar su tiempo.

| Columna | Qué poner |
| --- | --- |
| `video` | Enlace `https://` de un `.mp4` o `.m3u8`, mejor vertical de 1080×1920 |
| `link_ios` / `link_android` | Opcionales: dirección `https://` que se abre en cada sistema (p. ej. su tienda). Vacía, en ese sistema no hay botón |
| `time` | Segundos en pantalla, de 1 a 15. Si el video dura más, se corta |
| `target_views` | Jugadores distintos que tienen que verlo para que se retire (100 por defecto) |
| `date_start` | Cuándo empieza a mostrarse (déjalo como está para publicarlo ya) |
| `completed_at` | No tocar: se rellena solo al cumplir `target_views`. Vacío = sigue activo |

Los videos propios van en `legal/videos/` y se publican junto a las páginas legales (ver
[Política de privacidad](#política-de-privacidad-y-eliminación-de-cuenta)); quedan en
`https://nexo-gamer.expo.app/videos/<archivo>.mp4`.

La app descarga el video antes de enseñarlo y lo reproduce desde el teléfono (`src/lib/adVideo.ts`): EAS
Hosting no admite peticiones parciales (`Range`) y sin ellas iOS no reproduce desde internet. Si cambias un
video, súbelo con otro nombre: el anterior ya está guardado en los teléfonos.

## Errores

El usuario nunca ve mensajes técnicos: todo pasa por [errors.ts](src/lib/errors.ts). El detalle real
sale en la consola de desarrollo con el prefijo `[error]`.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `src/app` | Pantallas (Expo Router) |
| `src/hooks` | Red, sincronización y contenido con caché |
| `src/components` | Interfaz reutilizable y splash animado |
| `src/context` | Sesión, datos globales y tiempo real |
| `src/lib` | Cliente de Supabase, notificaciones y datos locales |
| `supabase/functions` | Edge Function `nexo-auth` (códigos por correo con Resend) |

## Obligar a actualizar

1. Sube `version` en `app.json`, compila y publica en la tienda.
2. Cuando ya esté disponible, pon ese número en el panel, **Versiones** (tabla `app_versions`).

Las versiones anteriores verán un aviso que no se puede cerrar, con un botón a la tienda.
Solo avisan las compilaciones que ya incluyen esta función.

## Paso de juegos a salas

La app ya no tiene catálogo de juegos. Las versiones anteriores **no funcionan** con el `db.sql` nuevo, así que:

1. Sube `version` en `app.json`, compila y súbela a las tiendas, con publicación manual.
2. Justo antes de enviarla a revisión, ejecuta [db.sql](database/db.sql) (borra la tabla `games` y crea las salas):
   el revisor prueba la versión nueva contra tu Supabase. Desde ese momento las versiones anteriores fallan.
3. Cuando esté aprobada, publícala y pon ese número como versión mínima en el panel, **Versiones**.

Para retirar antes el contenido de los juegos sin romper las versiones instaladas, ejecuta en el SQL Editor
`delete from public.games;` (la app borra su copia en la siguiente sincronización).
