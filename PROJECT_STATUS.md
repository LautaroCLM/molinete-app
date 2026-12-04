# Molinete: estado del proyecto

Actualizar solo ante cambios significativos (no registrar comandos). Última actualización: 2026-12-02.

## Implementado
- **Panel** (dueño y recepción): inicio, socios, asistencias, caja, inventario, reportes (solo dueño) y configuración (solo dueño). Modo claro y oscuro, desktop-first, preparado para PWA (manifest e ícono).
- **Base de datos** (Supabase): esquema multi-gimnasio con RLS, reglas de dinero y stock en funciones SQL atómicas, auditoría automática. Migraciones en `supabase/migrations` (33, todas aplicadas en local y en la nube).
- **Autenticación**: login, recuperación de contraseña, invitación de usuarios por email. **Sin registro público**: el administrador de la plataforma crea gimnasios, dueños y empleados (con contraseña) desde el panel `/admin`; el dueño no crea usuarios, solo los ve y los desactiva.
- **Ingreso con QR**: página pública `/q/<token>`, celular recordado, solo nombre de pila y estado de cuota; configuración y cartel imprimible (con el logo del gimnasio) en Configuración → Ingreso con QR.
- **Accesibilidad**: pantallas del socio y selector de ejercicios auditados con axe (sin violaciones en celular, tema oscuro y claro), objetivos táctiles de 40 px o más y foco atrapado en los diálogos.
- **Seguridad verificada**: `npm run verificar` (permisos por rol, aislamiento entre gimnasios, QR, panel de administración, logo en Storage, anulaciones).
- **Anular cobros y ventas** (solo dueño) deshace sus efectos: el socio vuelve a su cuota anterior y la venta repone el stock (los cobros se anulan del último al primero).
- **Logo del gimnasio**: lo sube el dueño en Configuración (Storage, bucket `logos`); se ve en el menú y la barra. Sin logo, iniciales.
- **Avatares de socios**: objeto con ojos y color fijos según el id (`socio-avatar.tsx`; formas de Open Bot Avatar, MIT, ver `THIRD_PARTY_NOTICES.md`).
- **Exportar a Excel** (solo dueño): socios, caja, inventario y asistencias.
- **Diseño**: negro con verde, degradados, animaciones sutiles (respetan "reducir movimiento"), modo oscuro por defecto.
- **Aviso de nueva versión**: si se publica la web con la pantalla abierta, aparece "Hay una nueva actualización" → Actualizar (`/api/version`).
- **App para Android** (PWA instalable): service worker, pantalla sin conexión, íconos y botón "Instalar la app". Ver README.
- **App del socio** (PWA desde el QR): instalable, abre su perfil con PIN y rutina sin registrar asistencia. Ver README.
- **App de escritorio para Windows** (`desktop/`, Tauri): ventana que carga la web publicada, con aviso de actualización del instalador. Ver README.
- **Registro de entrenamientos del socio**: series con peso y repeticiones, temporizador de descanso, récords y borrador. Ver README.
- **Progreso**: racha semanal y gráfico por ejercicio para el socio; panel de entrenamientos en la ficha para el personal. Ver README.
- **Avisos de cuota por WhatsApp**: botón Avisar con mensaje editable y registro de avisos. Ver README.
- **Videos de técnica, biblioteca de ejercicios e impresión de rutinas**. Ver README.
- **Rutinas propias del socio** (privadas, hasta 10) y **Mis récords**. Ver README.
- **Marca del gimnasio en la app del socio** (logo, color, bienvenida, ícono de la PWA). Ver README.
- **Rutinas del gimnasio para todos los socios** (`rutinas.para_todos`). Ver README.
- **Catálogo de ejercicios con fotos** (187, filtros por músculo y equipamiento). Ver README.
- **Músculos trabajados**: figura del cuerpo con series por músculo, en vivo y en el perfil del socio; los ejercicios propios del gimnasio cuentan si tienen músculo asignado en su biblioteca. Ver README.
- **Productos para el socio**: escena 2D de heladera y mostrador en su celular, solo precios (sin compra). El dueño elige qué productos se ven y dónde están (`productos.visible_socios`, `ubicacion`); `qr_productos` nunca devuelve costo ni stock.
- **Endurecimiento de seguridad** (análisis del 2026-12-02): recepción no puede leer el costo de los productos (solo el dueño, con `productos_costos`); el personal solo escribe las columnas de `gyms` y `perfiles` que usa la app; el logo tiene que ser el del Storage propio; el primer PIN del socio exige un código de alta de recepción; los anónimos no pueden llamar a las funciones del personal.
- **Pantallas de error** propias (panel, app del socio y error global) con "Reintentar".
- **QR rotativo**: además del cartel fijo, el gimnasio puede mostrar en una tablet o TV (`/pantalla-qr`) un QR que cambia cada 30 s; en ese modo el ingreso exige un código de los últimos ~3,5 minutos (HMAC con secreto por gimnasio). Se elige en Configuración → Ingreso con QR.
- **Suspensión de gimnasios** (administrador de la plataforma, en `/admin/<id>`): suspendido, su personal no ve ni escribe nada (RLS y funciones) y ve un aviso al ingresar; el QR queda pausado. Los datos se conservan.
- **Ley 25.326 (datos personales)**: página pública `/privacidad` (enlazada desde el login, el QR y el perfil del socio) y, en la ficha del socio, "Borrar datos personales" (solo el dueño, irreversible): anonimiza nombre, DNI, contacto y notas, borra celulares, PIN, entrenamientos, rutinas propias y avisos, y quita su nombre del historial; pagos y asistencias quedan sin datos personales. Revisar el texto de la política con un abogado; cada gimnasio debería inscribir su base en el Registro Nacional de Bases de Datos (AAIP).
- **Monitoreo de errores propio** (sin servicios externos): los errores del servidor (`onRequestError` en `src/instrumentation.ts`) y los que ven los usuarios (pantallas de error → `/api/errores`) se guardan en `errores_app` (máx. 300 por hora, 30 días). Se ven agrupados en `/admin/errores`, con el conteo de las últimas 24 h en `/admin`.
- **Importar socios desde Excel** (solo el dueño, Socios → Importar): .xlsx o .csv con plantilla descargable; reconoce encabezados comunes ("Apellido y Nombre", "Nro. Documento", "Celular", "Vto."…), muestra una vista previa (listos, ya cargados, repetidos, con error) y deja asignar un plan a los que no coinciden. `importar_socios` es todo o nada, hasta 2000 por vez, y saltea los DNI existentes sin pisarlos.
- **Aumento masivo de precios** (solo el dueño, Configuración → Aumento de precios): porcentaje (de -50 % a 200 %) con redondeo, sobre los planes y categorías de productos elegidos, ahora o desde una fecha, con vista previa. Los programados (`aumentos_precios`) se aplican solos el primer uso del sistema de ese día (layout del panel y `qr_productos`), en la zona horaria del gimnasio; se pueden cancelar mientras estén pendientes.
- **Reservas de clases con cupo**: el dueño arma la grilla semanal en Clases → Horarios (actividad, día, hora, duración, cupo, instructor). El socio reserva desde su app (botón "Clases") para los próximos 7 días y cancela hasta 1 hora antes; recepción ve las clases de cada día en Clases y anota o saca socios. Reglas en la base (`_reservar_clase`, con el horario bloqueado para el cupo): socio activo y cuota al día (días de gracia; por clase siempre; paquete con clases), hasta 7 reservas futuras.
- **Avisos de cuota automáticos por email**: el dueño los activa en Configuración. Una tarea diaria de Vercel (`vercel.json` → `/api/cron/avisos`, 9 h de Argentina, firmada con `CRON_SECRET`) manda con nodemailer y la cuenta de Gmail (`GMAIL_USER` + `GMAIL_APP_PASSWORD`) "vence en N días" (3 días antes o menos) y "venció" (hasta 10 días después), con los textos de WhatsApp del gimnasio, remitente con el nombre del gimnasio y respuesta a su email. No repite (10/20 días por tipo, contando WhatsApp), máx. 400 por corrida, y cada mail trae un enlace firmado de baja (`/avisos/baja`); recepción puede reactivarlos en la ficha. Las variables se cargan con `scripts/configurar-avisos-email.ps1`. En local, los mails van al buzón de prueba de Supabase (http://127.0.0.1:55424).
- **Multi-sede**: cada gimnasio tiene una o más sedes (`sedes`; los existentes arrancaron con "Principal"). Por sede: QR (token, activo, modo), asistencias, cajas y movimientos, stock (`stock_sedes`) y horarios de clases. Compartido: socios (la cuota vale en todas), planes, precios, rutinas y configuración. El dueño elige la sede con el selector de arriba (o "Todas", solo para mirar); recepción puede quedar asignada a una sede (`perfiles.sede_id`, en Configuración → Usuarios). La sede se completa sola al registrar (trigger `_asignar_sede` con `mi_sede()`); vender usa la sede de la caja abierta. Configuración → Sedes para crear, editar y archivar.
- **Cobro con link de Mercado Pago**: el dueño conecta la cuenta del gimnasio por OAuth (Configuración → Mercado Pago; tokens cifrados en `mp_cuentas`). Recepción genera el link desde la ficha del socio ("Link de pago", copiar o mandar por WhatsApp) y el socio paga desde su app ("Pagar mi cuota"). Mercado Pago avisa a `/api/mercadopago/webhook`; el servidor consulta el pago a la API de MP y `acreditar_pago_online` acredita la cuota una sola vez (como un cobro, medio mercado_pago, sin caja). El socio vuelve a `/pago`. Credenciales de la aplicación de MP (`MP_CLIENT_ID`, `MP_CLIENT_SECRET`) con `scripts/configurar-mercadopago.ps1`.
- **Socios en riesgo** (`/clientes/riesgo`, aviso en Inicio): activos que no renovaron (hasta 45 días), no vienen hace `dias_inactividad` días, vienen mucho menos que en las 6 semanas previas (`frecuencia_socios()`) o se anotaron y no arrancaron. Recepción contacta por WhatsApp o marca "Ya lo hablé" (`registrar_contacto_riesgo`, queda en `recordatorios` con tipo `riesgo`); el socio sale de la lista por 14 días y se mide cuántos volvieron.
- **Congelar la cuota** (ficha del socio, recuadro del estado): pausa de 1 a 90 días, desde hoy o programada hasta 30 días adelante; corre el vencimiento esos días (`congelar_cuota`). Si el socio entra durante el congelamiento, un trigger en `asistencias` lo termina y descuenta los días no usados; también se puede terminar o cancelar a mano (`terminar_congelamiento`). Vigente en `socios.congelado_desde/hasta` (protegidas por trigger), historial en `congelamientos` (se borra al anonimizar). Los congelados no aparecen en Socios en riesgo; el socio lo ve en su app.
- **Descuentos y promociones** (Configuración → Descuentos, solo dueño): porcentaje o monto fijo, para todos los planes o algunos, con vigencia opcional. Recepción lo elige al cobrar y el monto se calcula solo; el socio puede tener un descuento fijo (`socios.descuento_id`, desde Editar) que se propone solo. `cobrar(…, p_descuento)` valida que aplique y guarda en `pagos` `descuento_nombre` y `monto_lista`. Los links de Mercado Pago todavía cobran el precio de lista.
- **Historia del socio** (ficha, pestaña "Historia", la primera): alta, pagos (con descuento y anulados), cambios de plan, asistencias, congelamientos, avisos y contactos, reservas de clases, links de Mercado Pago, rutinas asignadas y entrenamientos, agrupados por día y con filtros. Se arma en `getSocio` (`linea`) leyendo las tablas existentes; sin migración.
- **Tareas del equipo** (panel en Inicio y "Notas y tareas" en la ficha del socio): texto, para cuándo (opcional, con vencidas en rojo), para quién (todo el equipo o una persona) y socio asociado. Todo el equipo las ve, crea y marca hechas (queda quién y cuándo); las borra quien la anotó o el dueño. Tabla `tareas` con RLS y trigger de coherencia; se borran al anonimizar al socio.
- **Cumpleaños**: fecha de nacimiento opcional en el alta/edición del socio; panel en Inicio con quienes cumplen hoy y en los próximos 7 días (botón "Saludar" por WhatsApp para los de hoy), edad en la ficha y saludo en la app del socio (`_qr_perfil.cumple_hoy`, el 29/2 se festeja el 28/2). Se borra al anonimizar y no se puede volver a cargar. La importación desde Excel todavía no la incluye.
- **Notificaciones push** en la app del socio (Web Push con claves VAPID, librería `web-push`): el socio las activa desde su perfil con su PIN ("Avisos en este celular"; en iPhone requiere instalar la app). La tarea diaria (`/api/cron/avisos`, 9 h) manda "tu cuota vence/venció" (mismo criterio que el email, sin repetir; quedan en `recordatorios` con canal `push`) y "hoy tenés clase" a quien reservó. Tabla `push_suscripciones` sin políticas (solo funciones `qr_push_*` y el servidor), atada al celular vinculado: se borra al desvincularlo o anonimizar. Claves: `scripts/configurar-push.ps1` (sin ellas, push queda apagado y la tarjeta no aparece).
- **CI en GitHub Actions** (`.github/workflows/ci.yml`): typecheck y lint en cada push a `main`.

## Publicación
- App: https://molinete-pi.vercel.app (Vercel, cuenta lautaroclm, región gru1).
- Base: Supabase proyecto `molinete`, ref `qnlydppzwskamjytacfm` (sa-east-1). Arrancó vacía, sin datos demo.
- Config de Auth de producción: sección `[remotes.production]` de `supabase/config.toml`; SMTP de Gmail configurado (remitente molinete361@gmail.com) y plantillas en español aplicadas.
- Git: rama `main`, remoto `origin` = https://github.com/LautaroCLM/molinete-app.git (todo subido).

## Pendiente / problemas abiertos
- **Límite de emails de Auth**: Supabase respondió 429 `over_email_send_rate_limit` en producción. Afecta invitaciones y recuperación de contraseña; revisar/subir el límite en Supabase → Authentication → Rate Limits.
- Probar de punta a punta en producción: alta de un gimnasio, invitación de un usuario, recuperación de contraseña.
- Posible usuario de prueba sin confirmar en Auth (intentos de registro con konix2412@gmail.com): revisar y borrar en Authentication → Users.
- Tras las pruebas: borrar de la base en la nube el gimnasio y los usuarios de prueba.
- App de escritorio: sin probar de punta a punta el flujo de actualización del instalador (hacen falta dos versiones); instalador sin firma de Windows (aviso de SmartScreen). **Guardar copia de la clave `%USERPROFILE%\\.molinete\\updater.key`.**
- Cobros/ventas anteriores a la migración de anulación no se pueden revertir automáticamente (sin foto del estado previo).
- Ideas descartadas por ahora: correo propio para recuperar contraseñas, dominio propio.
- Dominio propio (hoy `molinete-pi.vercel.app`); al cambiarlo, actualizar `site_url` en `config.toml` y aplicarlo.
- El freno de intentos del QR es por gimnasio, no por IP.
- Pendientes del análisis del 2026-12-02 (requieren decisión de producto):
  - Publicación desde la PC con `vercel deploy` (sube archivos locales, no el commit): conviene conectar Vercel al repo de GitHub.
  - El administrador elige la contraseña del dueño al dar el alta; no hay doble factor (decidido: no hace falta por ahora).
  - El panel carga todos los socios (con DNI) en cada pantalla: revisar al pasar de ~2.000 socios.

## Decisiones técnicas relevantes
- Next.js 16 (App Router, `proxy.ts`), Tailwind 4 + shadcn/ui, Recharts, zod; `cacheComponents` desactivado (todo depende de la sesión).
- El servidor fija la zona horaria de Argentina en `src/instrumentation.ts`.
- Roles: dueño y recepcionista. Recepción no ve totales, reportes, configuración ni auditoría, y no anula movimientos.
- Gastos de administración (alquiler, sueldos, servicios) los carga el dueño sin caja de turno.
- Los movimientos no se borran: se anulan con motivo.
