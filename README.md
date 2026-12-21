# Molinete: gestión para gimnasios

App web multi-gimnasio (SaaS) para socios, cuotas, asistencias, caja, inventario y reportes.
Nombre provisorio: **Molinete**.

**Estado: Etapas 1, 2 y 3 completas.** Interfaz, base de datos (Supabase), login, alta de gimnasios por el administrador, invitaciones por email, reglas de negocio e ingreso de socios con QR.

## Cómo correrlo (desarrollo)

Requiere Node 20 o más nuevo y Docker Desktop abierto.

```bash
npm install
npm run db:start
npm run seed
npm run dev
```

**Para mostrar la demo (rápido):** `npm run dev` compila cada pantalla al abrirla y se siente lento (de 1 a 7 segundos por módulo). Para presentar usá el modo producción, que es el mismo que usa Vercel: primero detené `npm run dev`, después

```bash
npm run demo
```

(compila una vez, tarda ~1 minuto, y queda en http://localhost:3000 con cambios de módulo de ~0,1 a 0,5 s). Si cambiás código, volvé a correr `npm run demo`.

- `npm run db:start` levanta Supabase en tu PC. Usa los puertos **554xx** para no chocar con otros proyectos de Supabase.
- `npm run seed` carga el gimnasio de demostración "Fuerza Sur".
- Después abrí <http://localhost:3000>.

### Usuarios de prueba
La contraseña es la misma para todos: `Molinete2026`.

| Email | Rol | Situación |
|---|---|---|
| martin@fuerzasur.com.ar | Dueño | No tiene caja abierta |
| sofia@fuerzasur.com.ar | Recepción | Tiene la caja abierta |
| lucas@fuerzasur.com.ar | Recepción | Dejó la caja de ayer sin cerrar |
| valeria@fuerzasur.com.ar | Profesor | Clases, rutinas y fichas; sin plata ni caja |
| admin@molinete.test | Administrador de la plataforma | Entra a `/admin` |

No hay registro público: **los gimnasios y sus usuarios los da de alta el administrador de la plataforma** desde `/admin` (ver abajo).

### Panel de administración (`/admin`)
Solo lo ve el administrador de la plataforma (vos). Desde ahí:
- **Nuevo gimnasio:** cargás los datos del gimnasio (nombre, dirección, localidad, teléfono, email), el dueño y los empleados, cada uno con su email y su contraseña (hay un botón para generar una). Al terminar muestra los datos de acceso listos para copiar y pasarle al cliente.
- **Lista de gimnasios:** socios, usuarios y último ingreso de cada uno.
- **Detalle de un gimnasio:** agregar usuarios (empleados u otro dueño), restablecer contraseñas y desactivar o reactivar usuarios.

No hay registro público de gimnasios. Para sumar empleados, el dueño **los invita con un código** (Configuración → Usuarios → Invitar: email y rol); la persona entra a `/unirse` con su email, el código y su contraseña. El código vale 7 días, una sola vez y solo para ese email. Vos también podés seguir creándolos desde `/admin`. El dueño además ve a su equipo, le cambia el rol y lo desactiva o reactiva, y en "Roles y permisos" crea roles propios y elige, módulo por módulo, qué ve y qué puede cambiar cada uno.

**Cómo se hace administrador un usuario** (una sola vez, con tu propio email):
1. En Supabase → Authentication → Users → Add user: tu email y contraseña, con **Auto Confirm User**.
2. En el SQL Editor:

```sql
insert into plataforma_admins (user_id) select id from auth.users where email = 'tu@email.com';
```

Al ingresar con ese usuario vas directo a `/admin`. En local, el administrador de prueba es `admin@molinete.test`.

### Herramientas locales
- **Studio** (ver y editar tablas): <http://127.0.0.1:55423>
- **Mailpit** (bandeja donde llegan los emails de invitación y de recuperación): <http://127.0.0.1:55424>

### Scripts
| Script | Qué hace |
|---|---|
| `npm run db:start` / `db:stop` | Prende o apaga Supabase local |
| `npm run db:reset` | Borra la base, aplica las migraciones y vuelve a cargar la demo |
| `npm run seed` | Recarga el gimnasio de demostración |
| `npm run verificar` | Corre 32 chequeos de seguridad: permisos por rol, aislamiento entre gimnasios e ingreso con QR (también genera un QR nuevo para la demo) |
| `npm run db:tipos` | Regenera `src/types/database.ts` después de cambiar el esquema |

### Atajos de teclado
`Ctrl K` busca un socio · `F2` registra una llegada · `F3` cobra · `F4` vende productos.

## Ingreso con QR (Etapa 3)
- **Para el dueño:** en Configuración → Ingreso con QR está el código, el enlace, el botón "Imprimir cartel" (A4), la opción de pausar el ingreso con QR y la de generar un QR nuevo, que invalida el anterior.
- **Para el socio:** escanea el QR y abre `/q/<código>`, una página pública sin login.
  - La primera vez escribe su DNI. El celular guarda solo un código de dispositivo, nunca el DNI.
  - **Si no es socio, se registra solo** ("¿Es tu primera vez? Registrate"): nombre, apellido, DNI, celular, email y PIN, aceptando la política de privacidad. Queda **sin plan** (ve "Falta tu plan: pasá por recepción") hasta que recepción le cobre a mano; nada se activa solo. En Socios figura "Se registró desde el QR". Función `qr_registrar_socio` (solo el servidor; mismas reglas del QR; no toca DNIs que ya son socios; freno de 3 altas por IP y 50 por gimnasio por día; queda en la auditoría).
  - Las siguientes veces entra solo con escanear.
- **Qué ve el socio:** su nombre de pila y el estado de la cuota (días que le quedan, por vencer, vencida o paquete de clases). A quien paga por clase le aparece "Acordate de abonar en recepción".
- **Qué no hace:** no registra pagos. Tampoco cuenta dos veces si el socio vuelve a escanear dentro de las 3 horas.
- **Protección:**
  - Las funciones públicas devuelven solo esos datos.
  - Un celular vinculado a un gimnasio no sirve en otro.
  - Después de 20 DNIs inexistentes en 10 minutos, se frenan los intentos por un rato.
- **En la recepción:** las llegadas por QR aparecen en Asistencias con la etiqueta "QR".

## Importar socios desde Excel

Solo el dueño, en Socios → **Importar** (`/clientes/importar`).

- Acepta `.xlsx` o `.csv` (hasta 3 MB y 2000 socios por vez). Hay una plantilla para descargar.
- La primera fila tiene los encabezados; **Nombre y DNI son obligatorios**. Reconoce nombres comunes de columnas: "Apellido y Nombre" o "Nombre completo" (también "Apellido, Nombre" en una celda), "Nro. Documento", "Celular", "Mail", "Plan", "Vto.", "Fecha de alta", "Notas". Los nombres en MAYÚSCULAS se pasan a formato normal.
- Antes de guardar muestra una vista previa: listos, ya cargados (se saltean sin pisar datos), repetidos en el archivo y con error (con el motivo y la fila). Los planes se emparejan por nombre; a los que no coinciden se les puede asignar uno.
- Se guarda con `importar_socios` (todo o nada; la base vuelve a validar cada fila). Lector en `src/lib/importar-socios.ts`.

## Reservas de clases

- **Dueño** (Clases → Horarios): grilla semanal con actividad, día, hora, duración, cupo e instructor. Archivar un horario lo saca de las reservas.
- **Recepción** (Clases): las clases de hoy y los próximos 7 días, con el cupo ocupado y quiénes reservaron (ícono de celular si fue desde la app). Puede anotar o sacar socios.
- **Socio** (app del QR → Clases): ve las clases de los próximos 7 días con los lugares libres, reserva y cancela hasta 1 hora antes.
- Reglas en la base (`clases_horarios`, `clases_reservas`, `_reservar_clase`): no se pasa el cupo aunque dos reserven a la vez; hace falta estar activo y con la cuota al día (con días de gracia; por clase siempre; paquete con clases restantes); hasta 7 reservas futuras por socio; no se reserva una clase que ya empezó.

## Avisos de cuota por email

- El dueño los activa en Configuración → **Avisos de cuota por email** (con un botón para mandarse uno de prueba).
- Todos los días a las 9 (cron de Vercel en `vercel.json`) se manda "tu cuota vence en N días" (3 días antes o menos) y "tu cuota venció" (hasta 10 días después) a los socios activos con email. Usa los mismos textos que los avisos de WhatsApp; el remitente es el nombre del gimnasio y las respuestas le llegan a su email.
- No se repite el mismo aviso por unos días (contando los de WhatsApp) y cada mail tiene un enlace para darse de baja; recepción puede reactivarlos en la ficha del socio.
- **Configuración del servidor** (una sola vez): `.\scripts\configurar-avisos-email.ps1` carga en Vercel `GMAIL_USER`, `GMAIL_APP_PASSWORD` y un `CRON_SECRET` aleatorio; después hay que volver a publicar.
- **En local** los mails no salen: llegan al buzón de prueba de Supabase en http://127.0.0.1:55424. Para disparar la tarea a mano: `curl http://localhost:3000/api/cron/avisos`.

## Sedes

- **Configuración → Sedes**: el dueño crea, renombra y archiva sedes (tiene que quedar al menos una activa). Una sede nueva arranca con su propio QR y stock en cero.
- **Por sede**: QR de ingreso (cartel o pantalla), asistencias, caja y movimientos, stock de productos y horarios de clases. **Compartido**: socios (su cuota vale en todas las sedes y su celular sirve en cualquiera), planes, precios, rutinas y configuración.
- **Selector de sede** (arriba, solo con más de una sede): el dueño elige con qué sede trabaja o "Todas las sedes" para mirar todo junto (en "Todas" no se puede registrar llegadas, abrir caja ni cargar stock). En Configuración → Usuarios se puede asignar a cada recepcionista una sede fija.
- La base completa la sede sola en cada alta (`_asignar_sede` + `mi_sede()`); vender descuenta del stock de la sede de la caja abierta y anular lo devuelve a esa sede.

## Cobro con Mercado Pago (link de pago)

- **Conectar** (dueño, Configuración → Mercado Pago): autoriza a Molinete en su cuenta de Mercado Pago (OAuth). La plata va directo a la cuenta del gimnasio. Los tokens se guardan cifrados (`mp_cuentas`, solo los lee el servidor) y se renuevan solos.
- **Cobrar**: en la ficha del socio, "Link de pago" genera un link por el plan elegido (vence en 48 h; si ya hay uno vigente se reusa) para copiar o mandar por WhatsApp. El socio también puede pagar desde su app con "Pagar mi cuota con Mercado Pago".
- **Acreditación**: Mercado Pago avisa a `/api/mercadopago/webhook`; el servidor consulta el pago a la API de MP (nunca confía solo en el aviso) y `acreditar_pago_online` acredita la cuota una sola vez, igual que un cobro en recepción (medio Mercado Pago, sin caja). Se puede anular como cualquier cobro. Al volver de MP, el socio ve el resultado en `/pago`.
- **Configuración del servidor** (una sola vez): crear la aplicación en el panel de desarrolladores de Mercado Pago con la URL de redirección `https://molinete-pi.vercel.app/api/mercadopago/oauth` y los permisos read, write y offline_access, y correr `.\scripts\configurar-mercadopago.ps1` (carga `MP_CLIENT_ID` y `MP_CLIENT_SECRET` en Vercel); después volver a publicar.

## Cómo está armado

### Seguridad
- **Separación entre gimnasios:** cada tabla lleva `gym_id`, y Row Level Security hace que cada usuario vea solo los datos de su gimnasio, aunque llame a la API directamente.
- **Recepción:**
  - Solo ve sus propios movimientos y cajas.
  - No ve totales generales, reportes, configuración ni auditoría.
  - No puede anular movimientos ni cambiar a mano un vencimiento o el stock.
- **Dinero y stock:** cobrar, vender, abrir y cerrar caja, cargar gastos, anular movimientos y ajustar stock son funciones de Postgres que corren en una sola transacción. Cada una valida el rol, que haya una caja abierta y el gimnasio, y deja registro en la auditoría.
- **Movimientos:** nunca se borran; se anulan con motivo.
- **Auditoría:** se registra sola, con triggers, en altas y cambios de socios, planes, productos, usuarios y configuración.

### Estructura

```
supabase/
  migrations/              Esquema, RLS, funciones de negocio y auditoría
  templates/               Emails de invitación y recuperación (en español)
  config.toml              Configuración local (puertos 554xx)
scripts/
  seed.ts                  Carga la demo reutilizando el generador de src/mocks
  verificar-seguridad.ts   Chequeos de RLS y permisos
src/
  proxy.ts                 Refresca la sesión y manda al login a quien no la tenga
  app/(auth)/              Ingreso, recuperar contraseña, bienvenida (invitados)
  app/auth/                Enlaces de los emails y cierre de sesión
  app/(panel)/             Pantallas del panel
  lib/supabase/            Clientes: con sesión (server.ts) y administrador (admin.ts, solo servidor)
  lib/data/                Lecturas por tema (base, socios, caja, clases, rutinas, config, reportes); las pantallas importan de "@/lib/data"
  lib/actions/             Escrituras por tema (acciones del servidor); utilidades compartidas en comun.ts
  lib/domain/cuota.ts      Estado de la cuota (igual que calcular_vencimiento en SQL)
  types/database.ts        Tipos generados desde la base
```

## Íconos

Los íconos son del Solar Icon Set (480 Design, licencia CC BY 4.0; el crédito está en Preferencias y en el menú del socio).
No se cargan de una librería: `npm run iconos` genera `src/components/iconos/index.tsx` solo con los que usa la app.
Para sumar uno, agregalo al `MAPA` de `scripts/generar-iconos.ts` (estilo `bold-duotone`; `linear` para flechas, cerrar y similares) y volvé a correr el script.
El gesto al pasar el mouse por el menú se elige con `animacion` en `src/components/layout/nav.ts`.

## Publicación
- **App:** https://molinete-pi.vercel.app (Vercel, región São Paulo). Se publica con `vercel deploy --prod`.
- **Base:** proyecto `molinete` en Supabase (São Paulo). Las migraciones se aplican con `npx supabase db push --remote`.
- **Variables en Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY`. Se cargan con `scripts/cargar-env-vercel.ps1`.
- **Configuración de Auth en la nube:** está en la sección `[remotes.production]` de `supabase/config.toml` y se aplica con `npx supabase config push --remote`.
- **Zona horaria:** `src/instrumentation.ts` fija la de Argentina en el servidor.

## Pendiente
- **Emails:** hoy Supabase usa su servidor de prueba, que solo envía a miembros de tu cuenta y con límite de 2 por hora.
  - Para que lleguen a cualquier recepcionista hace falta configurar un servidor de correo propio (SMTP, por ejemplo Gmail con contraseña de aplicación) en Supabase → Authentication → Emails → SMTP Settings.
  - Después hay que descomentar las plantillas en español de `config.toml` y aplicarlas con `config push`.
  - **Hasta entonces las invitaciones de usuarios no funcionan.** El email de confirmación de cuenta y "olvidé mi contraseña" sí funcionan, pero con el texto por defecto en inglés.
- **Anular un cobro no revierte el vencimiento del socio, y anular una venta no devuelve el stock.** El dueño puede corregirlos a mano.
- **Subir el logo del gimnasio** (requiere Storage).
- **Dominio propio:** hoy es `molinete-pi.vercel.app`. Al cambiarlo hay que actualizar `site_url` en `config.toml` y volver a aplicarlo.
- **El freno de intentos del QR es por gimnasio**, no por IP. Alguien podría trabar por 10 minutos la primera vinculación de otros socios (los ya vinculados no se ven afectados).


## App de escritorio (Windows)

Carpeta `desktop/` (Tauri v2): una ventana de Windows que carga la web publicada (https://molinete-pi.vercel.app). No cambia la web.

- **Cambios en la web:** llegan solos a todas las apps instaladas. Si la pantalla está abierta, aparece "Hay una nueva actualización" con el botón **Actualizar**.
- **Cambios en la ventana** (poco frecuentes): se publica un instalador nuevo. Al abrir, la app lo detecta y ofrece **Instalar ahora**.
- **Sin conexión:** muestra una pantalla de "Reintentar".
- **Descargas** (Excel) van a la carpeta Descargas y se muestran en el Explorador. Los enlaces externos se abren en el navegador.
- Requiere Rust (toolchain MSVC), Visual Studio Build Tools y Node.

Publicar una versión del instalador (solo cuando cambia `desktop/`):

```powershell
# 1) subir "version" en desktop\src-tauri\tauri.conf.json y desktop\src-tauri\Cargo.toml
# 2) compilar y preparar los archivos
.\scripts\publicar-escritorio.ps1 -Notas "Qué cambió"
# 3) publicar la web para que las apps instaladas lo reciban
vercel deploy --prod
```

El instalador para clientes nuevos queda en `public\desktop\Molinete-Setup.exe` (y en https://molinete-pi.vercel.app/desktop/Molinete-Setup.exe). Windows muestra "Windows protegió tu PC" porque no está firmado con certificado: **Más información > Ejecutar de todas formas**.

La clave que firma las actualizaciones está en `%USERPROFILE%\.molinete\updater.key`. **Guardá una copia fuera de la PC**: si se pierde, las apps ya instaladas no podrán actualizarse y habría que reinstalarlas. No se sube al repositorio.


## App para el celular (Android)

La web es una PWA instalable: no hay APK ni tienda. En Chrome para Android, entrá a https://molinete-pi.vercel.app, abrí el menú de Chrome y tocá **Instalar app** (también aparece "Instalar la app" en el menú del usuario y en la pantalla de ingreso). Queda con su ícono, en pantalla completa, y se actualiza sola.

- `public/sw.js`: service worker. Las páginas siempre salen de la red; sin conexión muestra `public/offline.html`. Solo guarda archivos estáticos con hash.
- `src/app/manifest.ts`: nombre, colores e íconos (incluye `public/icon-maskable-512.png`).
- En iPhone se agrega desde Safari: Compartir > Agregar a pantalla de inicio.


### App del socio (instalable desde el QR)

El socio puede instalar su propio acceso: en la pantalla de bienvenida del QR aparece la tarjeta **"Tené <gimnasio> en tu celular"** (solo si Chrome permite instalar). El ícono instalado (logo del gimnasio) abre directo su perfil (PIN y rutina), con una pantalla de carga con el logo y el nombre del gimnasio (`SplashGimnasio`; la de Molinete queda para la app del personal). Si en cambio el celular tiene instalada la app general (o abre molinete-pi.vercel.app), la pantalla de ingreso muestra **"Ver mi perfil en <gimnasio>"** una vez que ese celular entró con el QR (se recuerda en el celular: `src/lib/perfil-guardado.ts`).

- **Elegí tu gimnasio** (`/q/inicio`, donde abre la app instalada): si el celular conoce un solo gimnasio entra directo a su perfil; si conoce varios o ninguno, muestra "Escanear el QR de la entrada" (cámara con el detector de QR de Chrome; si el celular no lo tiene, explica que use la cámara), **Tus gimnasios** y la lista completa (con buscador si hay más de 6). Desde el perfil, "Cambiar de gimnasio" vuelve a esta pantalla. Los gimnasios del celular se guardan en `src/lib/perfil-guardado.ts` (hasta 10). La lista pública (`getGimnasiosPublicos`) trae solo nombre, localidad, logo y color, **nunca el token del QR**: elegir un gimnasio donde el celular no entró nunca pide escanear el QR de la entrada.
- El perfil abre con `?app=1`: **no registra asistencia**. La asistencia solo se registra al escanear el QR del gimnasio.
- Manifest: `src/app/q/[token]/manifest.webmanifest/route.ts`. Es **una sola app del socio** (id y alcance `/q/`), distinta de la del personal (`/`): toma el nombre y el ícono del gimnasio donde se instaló. Las instaladas antes de este cambio (una por QR) quedan como apps aparte; conviene desinstalarlas e instalar de nuevo.
- Si el gimnasio regenera el QR (Configuración), la app instalada muestra "Este QR ya no funciona" con **"Escanear el QR nuevo"**: no hace falta reinstalarla (el ícono queda el que se instaló).
- Con la app en segundo plano más de 5 minutos, el perfil vuelve a pedir el PIN.
- **QR fijo o rotativo**: en Configuración → Ingreso con QR el dueño elige entre el cartel impreso (QR fijo) o una pantalla (`/pantalla-qr`, en una tablet o TV con cualquier usuario del personal) con un QR que cambia cada 30 s. En modo pantalla, una foto vieja del QR deja de servir a los pocos minutos y el cartel impreso ya no registra ingresos.
- **Primer PIN con código de alta**: para elegir su PIN, el socio necesita un código de 6 números que genera recepción en su ficha ("Código para la app"; si ya tenía PIN, "Restablecer"). Vale 48 h, sirve una vez y admite 5 intentos. Así el DNI solo no alcanza para abrir el perfil de otro.

### Registro de entrenamientos (socio)

El perfil del socio (con PIN) tiene una barra abajo con tres pestañas: **Inicio** (estado de la cuota, clases, productos y sus últimos entrenamientos), **Entrenamiento** (tarjetas de sus rutinas agrupadas en Mis rutinas / De tu entrenador / Del gimnasio, cada una con "Empezar rutina" y un menú para ver ejercicios, editar o eliminar; sin rotación de días: el socio elige qué hacer. Las rutinas de varios días muestran una tarjeta por día) y **Perfil** (progreso, estadísticas, mediciones —en la app solo peso y altura—, asistencias, pagos y datos). La pestaña elegida se recuerda durante la sesión.

Desde la pestaña Entrenamiento, en "Tu rutina" el socio toca **Empezar entrenamiento**: anota peso y repeticiones por serie (precargados con lo que hizo la última vez), marca cada serie con ✓ y arranca un temporizador de descanso (según el descanso de la rutina; −15 s / +15 s / Saltar). Al terminar se guarda y se anuncian los **récords** (mejor 1RM estimado de Epley por ejercicio; la primera vez no cuenta). La pantalla tiene arriba una barra fija (Entreno para salir, reloj de descanso, Terminar; duración, volumen y series en vivo y la figura de músculos) y cada ejercicio una tabla Serie / Anterior / KG / Reps / ✓, con chips de Descanso (elegible) y Nota, y Agregar serie. Tocar "Anterior" copia lo de la última vez. La flecha "Entreno" lo minimiza: en el perfil queda una isla flotante (tiempo, ejercicio en curso, retomar o descartar) que lee el borrador local, así que sigue ahí aunque se cierre la app. Si cierra la app a mitad, retoma donde estaba (borrador local de hasta 8 h). El perfil lista sus últimos entrenamientos.

**Al terminar:** "Terminar" abre **Guardar entreno** (duración, volumen, series, fecha, gimnasio, rutina; volver, Guardar o Descartar) y recién Guardar lo graba. Después aparece **¡Bien hecho!** con el carrusel de tarjetas y las opciones Historias, Más, Copiar texto y Descargar, y el botón Listo.

**Tarjetas para compartir:** al guardar se generan imágenes en formato historia (1080×1920): resumen (duración, kg levantados, series y ejercicios), cada récord nuevo (hasta 3) y el mayor peso del día, con el logo del gimnasio, su color y el de Molinete. Se comparten directo (Instagram, WhatsApp; Web Share API) o se descargan. Se dibujan en el celular con canvas (`tarjetas-compartir.tsx`), sin servidor ni librerías.

- Base: `entrenamientos` y `entrenamiento_series` (sin políticas: solo se usan por funciones con celular vinculado + PIN, con el mismo freno de intentos del perfil).
- Guardar es idempotente (`cliente_id`): reintentar no duplica.
- Pantalla: `src/app/q/[token]/entrenamiento.tsx`; utilidades en `src/lib/entrenamiento.ts`.

### Progreso de entrenamientos

- **Socio** (perfil con PIN): chip de **racha** (semanas seguidas, lunes a domingo, con al menos una asistencia) y **"Ver mi progreso"**: gráfico por ejercicio de fuerza estimada (1RM) o peso máximo, con el avance en kg. Gráfico SVG propio (sin librerías) en `src/app/q/[token]/grafico-progreso.tsx`.
- **Personal** (ficha del socio, dueño y recepción): panel **Entrenamientos** con sesiones y volumen de 30 días, récords, evolución por ejercicio (Recharts) y últimos entrenamientos. Solo lectura: las tablas de entrenamientos no se pueden escribir directo.

### Avisos de cuota por WhatsApp

Con un clic: abre WhatsApp (wa.me) con el mensaje escrito y registra quién avisó y cuándo (tabla `recordatorios`); el personal solo aprieta enviar. No usa la API de WhatsApp: no tiene costo ni necesita aprobación de Meta.

- **Dónde:** botón **Avisar cuotas** en Socios (lista de por vencer y vencidas, una por una), ícono en las listas del Inicio, botón en la ficha y opción en el menú de cada socio. Solo aparece si la cuota está por vencer o vencida y el teléfono sirve (`src/lib/whatsapp.ts` lo normaliza a 549 + área + número, sin 0 ni 15).
- **Mensajes:** el dueño los edita en Configuración → "Mensajes de WhatsApp" (variables `{nombre}`, `{gimnasio}`, `{plan}`, `{cuando}`, `{vence}`); vacío = texto original.
- "Avisado hace…" evita avisar dos veces al mismo socio (45 días de memoria).
- La app de escritorio (0.1.1) abre estos enlaces en el navegador del sistema.

### Biblioteca de ejercicios, videos de técnica e impresión de rutinas

- **Videos:** cada ejercicio de una rutina puede llevar un enlace de **YouTube o Vimeo** (https; se valida en el formulario y en la base). El socio lo ve con **Ver técnica** en su perfil y durante el entrenamiento (YouTube se incrusta sin cookies; Vimeo con su reproductor).
- **Biblioteca** (`/rutinas/biblioteca`, dueño y recepción): ejercicios propios del gimnasio con grupo y video. Al armar una rutina, el nombre sugiere la biblioteca y unos 70 ejercicios comunes (`src/lib/ejercicios-base.ts`); al elegir uno de la biblioteca se trae su video, y un ejercicio nuevo con video se puede guardar con un botón.
- **Imprimir** (`/imprimir-rutina/<id>`, con `?socio=<id>` para ponerle el nombre): hoja A4 con cada día, ejercicios, series, repeticiones, descanso y casilleros para anotar los kg a mano. Botones en la lista de rutinas y en la ficha del socio.

### Rutinas propias y récords del socio

Desde su perfil (con PIN), el socio puede **armar sus propias rutinas** ("Crear mi rutina"): nombre, días y ejercicios, con las sugerencias de ejercicios comunes y los de la biblioteca de su gimnasio (con sus videos). Hasta 10 por socio, con los mismos límites que las del personal. Las entrena igual que las asignadas (series, descanso, récords).

- **Privadas:** el personal no las ve ni por la pantalla ni por la base (`rutinas.socio_id`, políticas RLS), y no puede asignarlas, editarlas ni archivarlas. El historial de entrenamientos que ve el personal las anota solo como "Rutina propia". Entre socios tampoco se ven.
- **Mis récords:** botón "Ver mis récords" (mejor marca, fuerza estimada y récords batidos por ejercicio).
- Código: `src/app/q/[token]/rutina-propia-editor.tsx`; funciones `qr_rutina_guardar`, `qr_rutina_eliminar`, `qr_biblioteca` y `qr_records`.

### Marca del gimnasio en la app del socio

En Configuración → Gimnasio, el dueño elige el **color principal** y una **frase de bienvenida**; el logo es el que ya sube ahí. La app del socio (`/q/<token>`) muestra el logo en el encabezado, repinta botones y acentos con el color, usa la frase en vez de "¡Buen entrenamiento!" y la repite en el perfil. La app instalada toma el logo como ícono (`/q/<token>/icono/<tamaño>`, PNG generado sobre el color); las barras del sistema (arriba y abajo) quedan neutras, negras o blancas según el tema, nunca del color del gimnasio. El cartel QR imprimible también lleva el logo del gimnasio arriba del nombre y el marco del código en su color. El ícono se arma como PNG con `sharp` (el logo se sube como WebP). Sin personalizar, queda la marca de Molinete. Datos: `gyms.color_acento`, `gyms.msg_bienvenida`; `qr_gimnasio` los devuelve.

### Rutinas del gimnasio para todos los socios

Al armar o editar una rutina, el personal puede activar **"Visible para todos los socios"**: todos los socios del gimnasio la ven en su perfil (etiqueta GIMNASIO) y pueden entrenarla, sin asignarla uno por uno. En Rutinas figura como "Para todos los socios"; si se archiva, deja de verse. Si además está asignada a un socio, le aparece una sola vez. Columna `rutinas.para_todos` (solo rutinas del gimnasio, no las propias de un socio).

### Catálogo de ejercicios con fotos

Al armar una rutina (panel y celular del socio), "Elegir del catálogo" abre un selector con **187 ejercicios en español**, cada uno con foto (posición inicial y final), buscador, filtro por **músculo** y por **equipamiento**; se pueden elegir varios a la vez. Primero salen los de la biblioteca del gimnasio (con su video). Las rutinas muestran la foto de cada ejercicio del catálogo. Escribir el nombre a mano sigue funcionando.

- Datos: `src/lib/catalogo-ejercicios.ts` (id, nombre, músculo principal, secundarios y equipamiento). Se vincula por nombre, sin cambios en la base.
- Imágenes: 122 ejercicios usan **ilustraciones con el músculo resaltado** (`public/ejercicios/*.webp`, 1,2 MB), derivadas de [Everkinetic](https://github.com/everkinetic/data) vía [open-exercise-muscles](https://github.com/ABaiMate/open-exercise-muscles), licencia **CC BY-SA 4.0**: el crédito se muestra en el selector y en el detalle del ejercicio (`credito-ilustraciones.tsx`) y está en `public/ejercicios/LICENCIA.txt`; no quitarlo. La equivalencia está en `ILUSTRACION` (`catalogo-ejercicios.ts`).
- El resto usa las fotos de [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (dominio público), desde el CDN jsDelivr. Datos de músculos y equipamiento: free-exercise-db.
- Para sumar ejercicios: agregar una fila en el catálogo con el id (carpeta) de esa base.

### Músculos trabajados (figura del cuerpo)

El socio ve un cuerpo de frente y de espalda con los músculos pintados según las series que hizo, más la lista ordenada (músculo y series):

- **Durante el entrenamiento:** botón del muñeco arriba a la derecha; muestra solo las series marcadas como hechas.
- **En su perfil:** "Ver mis músculos" en Tus entrenamientos, con período de 7 días, 30 días o 3 meses (función `qr_series_por_ejercicio`).

Cada serie suma 1 al músculo principal del ejercicio y 0,5 a los de apoyo. Los ejercicios que no están en el catálogo cuentan si el gimnasio les asignó un músculo en Rutinas → Biblioteca de ejercicios (solo el principal, columna `biblioteca_ejercicios.musculo`); los que no tienen ninguno no se pueden asignar y se avisa cuántas series quedaron afuera. En la biblioteca esos ejercicios figuran con un aviso "Sin músculo". La figura sale de `src/lib/figura-cuerpo.ts` (polígonos de react-body-highlighter, MIT) y el cálculo de `src/lib/musculos.ts`.
