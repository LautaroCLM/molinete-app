/** Centro de ayuda: qué se hace en cada pantalla del panel, en preguntas cortas. Texto puro, sin lógica de negocio. */

export interface TemaAyuda {
  pregunta: string
  respuesta: string
  /** Solo lo ve el dueño (recepción no tiene esa función). */
  soloDueno?: boolean
  /** Solo lo ve recepción (al dueño no le aplica). */
  soloRecepcion?: boolean
}

export interface SeccionAyuda {
  /** Ruta del panel; los segmentos dinámicos van como [id]. */
  ruta: string
  titulo: string
  resumen: string
  temas: TemaAyuda[]
  /** Pantalla que recepción no puede abrir: sus temas no aparecen en su búsqueda. */
  soloDueno?: boolean
}

export const ATAJOS: { tecla: string; accion: string }[] = [
  { tecla: "F2", accion: "Registrar la llegada de un socio" },
  { tecla: "F3", accion: "Cobrar una cuota" },
  { tecla: "F4", accion: "Vender productos" },
  { tecla: "Ctrl K", accion: "Buscar un socio por nombre o DNI" },
  { tecla: "?", accion: "Abrir esta ayuda" },
]

export const AYUDA: SeccionAyuda[] = [
  {
    ruta: "/",
    titulo: "Inicio",
    resumen: "El resumen del día: quién vino, las clases de hoy, qué cuotas vencen, cumpleaños, socios en riesgo y las tareas del equipo.",
    temas: [
      {
        pregunta: "¿Puedo elegir qué ver en Inicio?",
        respuesta: "Sí. Tocá \"Personalizar\" arriba a la derecha: prendé o apagá cada bloque y ordenalos con las flechas. Es solo para vos; cada persona del equipo tiene el suyo. \"Volver a como viene\" lo deja como al principio.",
      },
      {
        pregunta: "¿Cómo pongo una meta del mes?",
        respuesta: "En Inicio, \"Poner meta\" (o \"Cambiar\" si ya tenés una): cuánto querés facturar y cuántos socios nuevos sumar. Vale para todos los meses hasta que la cambies. La barra muestra cuánto llevás y la rayita, dónde tendrías que estar hoy para llegar; abajo te dice cuánto falta por día. La ven quienes pueden ver Reportes.",
        soloDueno: true,
      },
      {
        pregunta: "¿Qué es \"Ahora en el gimnasio\"?",
        respuesta: "Quiénes registraron la llegada en la última hora y media: los que probablemente están entrenando (no se registra la salida, así que es una estimación). Arriba de todo aparecen los que tienen la cuota vencida, para que les cobres antes de que se vayan.",
      },
      {
        pregunta: "¿Contra qué se comparan los números de arriba?",
        respuesta: "Contra el mes pasado hasta el mismo día y hora: por ejemplo, el 18 a las 20 h se compara con el 1 al 18 del mes anterior hasta las 20 h. Así ves si el mes viene mejor o peor sin esperar a que termine. Verde es que sube; rojo, que baja. En Cuotas vencidas ves cuántas vencieron este mes y todavía no se renovaron.",
      },
      {
        pregunta: "¿Qué muestra \"Clases de hoy\"?",
        respuesta: "La clase en curso o la próxima (cuánto falta, lugares ocupados y lista de espera) y el resto de las clases del día. En las que ya terminaron ves cuántos vinieron de los anotados. Tocá una para ir directo a esa clase. Aparece si tenés clases ese día y tu rol puede ver Clases.",
      },
      {
        pregunta: "¿Cómo registro que llegó un socio?",
        respuesta: "Con \"Registrar llegada\" arriba a la derecha (o F2): buscás por nombre o DNI y ves al instante si tiene la cuota al día. Si el gimnasio tiene el QR activo, el socio también puede registrarse solo escaneándolo.",
      },
      {
        pregunta: "¿Qué son los socios en riesgo?",
        respuesta: "Socios activos que no renovaron, que hace días que no vienen o que vienen mucho menos que antes. Desde el aviso podés escribirles por WhatsApp o marcar \"Ya lo hablé\"; salen de la lista por 14 días.",
      },
      {
        pregunta: "¿Cómo anoto una tarea para el equipo?",
        respuesta: "En el panel de tareas escribís qué hay que hacer, opcionalmente para cuándo y para quién. Todo el equipo la ve y cualquiera la puede marcar como hecha. Si es sobre un socio, anotala desde su ficha.",
      },
      {
        pregunta: "¿Cómo saludo a un socio que cumple años?",
        respuesta: "En el panel de cumpleaños aparecen los de hoy y los próximos 7 días. Para los de hoy, \"Saludar\" abre WhatsApp con un mensaje listo. La fecha de nacimiento se carga al editar al socio.",
      },
    ],
  },
  {
    ruta: "/clientes",
    titulo: "Socios",
    resumen: "La lista de socios con el estado de su cuota. Desde acá das de alta, buscás y filtrás.",
    temas: [
      { pregunta: "¿Cómo doy de alta un socio?", respuesta: "Con \"Nuevo socio\": nombre, DNI, teléfono y plan. El vencimiento se calcula solo al cobrarle la primera cuota." },
      { pregunta: "¿Qué significa cada estado de cuota?", respuesta: "Al día: pagó y no venció. Por vencer: vence en los próximos días. Vencida: pasó la fecha (puede seguir entrando durante los días de gracia que configure el dueño). Congelada: la cuota está en pausa." },
      { pregunta: "¿Cómo paso los socios que tenía en Excel?", respuesta: "Con \"Importar\" subís un .xlsx o .csv (hay una plantilla para descargar). Ves una vista previa antes de confirmar y los DNI que ya existen no se pisan.", soloDueno: true },
      { pregunta: "¿Cómo exporto la lista?", respuesta: "Con \"Exportar\" descargás un Excel con los socios y su estado.", soloDueno: true },
    ],
  },
  {
    ruta: "/clientes/riesgo",
    titulo: "Socios en riesgo",
    resumen: "Socios que probablemente estén por dejar: no renovaron, no vienen o vienen mucho menos.",
    temas: [
      { pregunta: "¿Qué hago con cada uno?", respuesta: "Escribile por WhatsApp con el botón o, si ya hablaste por otro medio, marcá \"Ya lo hablé\". Sale de la lista por 14 días y se mide cuántos volvieron." },
      { pregunta: "¿Cuántos días sin venir cuentan como riesgo?", respuesta: "Lo define el dueño en Configuración (días de inactividad). Los socios con la cuota congelada no aparecen." },
    ],
  },
  {
    ruta: "/clientes/nuevo",
    titulo: "Nuevo socio",
    resumen: "Alta de un socio nuevo.",
    temas: [
      { pregunta: "¿Qué datos son obligatorios?", respuesta: "Nombre, apellido y DNI. Teléfono y email sirven para los avisos de cuota; la fecha de nacimiento, para los cumpleaños." },
      { pregunta: "¿Puedo darle un descuento fijo?", respuesta: "Sí: si el dueño creó descuentos, elegí uno en \"Descuento\" y se va a proponer solo cada vez que le cobres." },
    ],
  },
  {
    ruta: "/clientes/importar",
    soloDueno: true,
    titulo: "Importar socios",
    resumen: "Carga masiva de socios desde un Excel o CSV.",
    temas: [
      { pregunta: "¿Qué formato tiene que tener el archivo?", respuesta: "Una fila por socio con encabezados. Se reconocen nombres comunes como \"Apellido y Nombre\", \"Nro. Documento\", \"Celular\" o \"Vto.\". Si dudás, descargá la plantilla." },
      { pregunta: "¿Qué pasa con los socios que ya estaban?", respuesta: "Los DNI existentes se saltean sin modificarlos. La importación es todo o nada: si algo falla, no se carga ninguno." },
    ],
  },
  {
    ruta: "/clientes/[id]",
    titulo: "Ficha del socio",
    resumen: "Todo sobre un socio: cuota, datos, tareas, rutinas, asistencias, mediciones y su historia completa.",
    temas: [
      { pregunta: "¿Cómo le cobro la cuota?", respuesta: "Con \"Cobrar\": elegís plan, medio de pago y, si corresponde, un descuento. El vencimiento se corre solo. Necesitás tener la caja abierta." },
      { pregunta: "¿Cómo le mando un link de Mercado Pago?", respuesta: "Con \"Link de pago\" (si el dueño conectó Mercado Pago) lo copiás o lo mandás por WhatsApp. Cuando paga, la cuota se acredita sola." },
      { pregunta: "¿Cómo le aviso que se le vence la cuota?", respuesta: "Con \"Avisar\" se abre WhatsApp con un mensaje que podés editar. Queda registrado en su historia." },
      { pregunta: "¿Puedo hacer algo con varios socios a la vez?", respuesta: "Sí. En Socios filtrá (pestañas, plan, última visita, antigüedad) y marcá las casillas, o la de arriba para elegir a todos los de la lista. Abajo aparece la barra: mensaje a la app, avisar la cuota por WhatsApp, cambiar el plan, dar de baja o reactivar, y exportar a Excel. Hasta 500 por vez para los cambios." },
      { pregunta: "¿Cómo registro el apto físico?", respuesta: "El dueño lo activa en Configuración → Planes y cuotas (\"Pedir apto físico\"). Después, en la ficha del socio, \"Cargar apto\" con la fecha en que vence el certificado (propone un año). Al registrar la llegada se avisa si no lo trajo o se le venció, y en Socios está el filtro \"Sin apto\". También se carga al dar de alta o editar al socio." },
      { pregunta: "¿Cómo congelo la cuota (viaje, lesión)?", respuesta: "En el recuadro del estado, \"Congelar cuota\": de 1 a 90 días, desde hoy o programado. El vencimiento se corre esos días. Si viene antes, se termina solo y se descuentan los días no usados." },
      { pregunta: "¿Cómo le doy acceso a la app?", respuesta: "Con \"Código para la app\" generás un código de 6 números (vale 48 horas, una sola vez). El socio escanea el QR del gimnasio, lo ingresa y elige su PIN." },
      { pregunta: "¿Cómo cargo sus mediciones?", respuesta: "En \"Mediciones\", \"Cargar medición\": completá solo lo que midas (peso, grasa, perímetros). La altura se pide una vez y se usa para el IMC. El socio también ve la evolución en su app." },
      { pregunta: "¿Dónde veo todo lo que pasó con el socio?", respuesta: "En la pestaña \"Historia\": pagos, cambios de plan, asistencias, avisos, clases, rutinas y entrenamientos, por día y con filtros." },
      { pregunta: "¿Cómo borro sus datos si me lo pide?", respuesta: "\"Borrar datos personales\" anonimiza nombre, DNI y contacto y borra sus datos de la app (Ley 25.326). Pagos y asistencias quedan sin datos personales. No se puede deshacer.", soloDueno: true },
    ],
  },
  {
    ruta: "/clientes/[id]/editar",
    titulo: "Editar socio",
    resumen: "Cambiar los datos personales, el plan o el descuento fijo de un socio.",
    temas: [
      { pregunta: "¿Puedo cambiarle el vencimiento a mano?", respuesta: "No: el vencimiento solo cambia al cobrar, congelar o anular un cobro, para que la caja y la cuota siempre coincidan." },
    ],
  },
  {
    ruta: "/asistencias",
    titulo: "Asistencias",
    resumen: "Quién vino y cuándo, día por día.",
    temas: [
      { pregunta: "¿Cómo registro una llegada?", respuesta: "Con \"Registrar llegada\" (o F2). Si el socio usa el QR, aparece acá solo." },
      { pregunta: "¿Puedo ver las de otra sede?", respuesta: "Sí: el dueño elige la sede con el selector de arriba. Recepción ve la sede a la que está asignada." },
    ],
  },
  {
    ruta: "/clases",
    titulo: "Clases",
    resumen: "Las clases de cada día con quién reservó, quién vino y la lista de espera.",
    temas: [
      { pregunta: "¿Cómo anoto a un socio en una clase?", respuesta: "En la clase del día, buscalo y anotalo. Necesita estar activo y con la cuota al día, y la clase tiene que tener lugar." },
      { pregunta: "¿Cómo marco quién vino y quién faltó?", respuesta: "Cuando la clase empieza, cada socio tiene \"Vino\" y \"Faltó\". Si registró su llegada al gimnasio queda como vino solo (\"Llegó\"). Con \"Faltaron los demás\" marcás de una vez a los que quedan. Podés marcar clases de hasta 30 días atrás: en la tira de días se ven también los anteriores." },
      { pregunta: "¿Dónde veo las faltas de un socio?", respuesta: "En su ficha, debajo del calendario de asistencias: cuántas clases reservadas vino y a cuántas faltó en los últimos 60 días. En la Historia, cada reserva dice si vino o faltó." },
      { pregunta: "¿Cómo funciona la lista de espera?", respuesta: "Si la clase está llena, el socio se anota en la espera desde su app. Cuando alguien cancela, entra solo el primero de la fila y le llega un aviso al celular." },
      { pregunta: "¿Cómo armo la grilla de clases?", respuesta: "En \"Horarios\": actividad, día, hora, duración, cupo e instructor. Se repite todas las semanas. Elegí el profesor a cargo (cualquiera de tu equipo cuyo rol pueda editar Clases, o vos) y la clase aparece en su cuenta.", soloDueno: true },
      { pregunta: "Soy profesor: ¿dónde veo mis clases?", respuesta: "En Clases arrancás viendo solo las tuyas (\"Mis clases\"); con \"Todas\" ves la grilla completa. Ahí anotás socios y marcás quién vino.", soloRecepcion: true },
    ],
  },
  {
    ruta: "/clases/horarios",
    soloDueno: true,
    titulo: "Horarios de clases",
    resumen: "La grilla semanal de clases con su cupo.",
    temas: [
      { pregunta: "¿Cómo agrego una clase?", respuesta: "Con \"Nuevo horario\": actividad, día de la semana, hora, duración, cupo e instructor." },
      { pregunta: "¿Hasta cuándo puede cancelar un socio?", respuesta: "Hasta 1 hora antes desde su app. Después, solo recepción lo puede sacar." },
    ],
  },
  {
    ruta: "/caja",
    titulo: "Caja",
    resumen: "El turno de caja: apertura, cobros, ventas, gastos y cierre con arqueo.",
    temas: [
      { pregunta: "¿Cómo abro la caja?", respuesta: "Con \"Abrir caja\" cargás el efectivo inicial. Todo lo que cobres y vendas en tu turno queda en esa caja." },
      { pregunta: "¿Cómo registro un gasto o un retiro?", respuesta: "Con la caja abierta, \"Registrar gasto\" (o \"Otro ingreso\") con monto, medio y descripción." },
      { pregunta: "¿Dónde cargo el alquiler o los sueldos?", respuesta: "Con \"Gasto de administración\": no necesita caja abierta y no se mezcla con el turno de recepción.", soloDueno: true },
      { pregunta: "¿Cómo cierro la caja?", respuesta: "Con \"Cerrar caja\" contás el efectivo. Se compara con el efectivo esperado y queda registrada la diferencia." },
      { pregunta: "Me equivoqué en un cobro, ¿cómo lo anulo?", respuesta: "Los movimientos no se borran: el dueño los anula con un motivo y se deshacen sus efectos (la cuota vuelve atrás o el stock se repone). Avisale al dueño.", soloRecepcion: true },
      { pregunta: "¿Cómo anulo un movimiento?", respuesta: "En el movimiento, \"Anular\" con un motivo. Los cobros de un socio se anulan del último al primero.", soloDueno: true },
    ],
  },
  {
    ruta: "/inventario",
    titulo: "Inventario",
    resumen: "Productos, precios y stock de la heladera y el mostrador.",
    temas: [
      { pregunta: "¿Cómo vendo un producto?", respuesta: "Con \"Vender\" arriba (o F4): elegís productos y medio de pago. El stock baja solo. Necesitás la caja abierta." },
      { pregunta: "¿Cómo cargo un producto nuevo?", respuesta: "Con \"Nuevo producto\": nombre, categoría, precio de venta y stock inicial. El stock mínimo te avisa cuando hay que reponer.", soloDueno: true },
      { pregunta: "¿Cómo repongo stock?", respuesta: "Con un movimiento de stock sobre el producto (entrada, ajuste o pérdida). Siempre queda registrado quién lo hizo.", soloDueno: true },
      { pregunta: "¿Cómo registro una compra a un proveedor?", respuesta: "En la pestaña Compras, \"Nueva compra\": elegís el proveedor, buscás cada producto y ponés cantidad y costo por unidad. Al registrarla suma el stock en la sede elegida y el costo del producto pasa a ser el de esta compra (ves cómo queda el margen). Podés pagarla con la caja, por fuera de la caja (cuenta como gasto) o no registrar el pago.", soloDueno: true },
      { pregunta: "¿Qué es \"Para reponer\"?", respuesta: "En Compras, la lista de productos en el stock mínimo o por debajo, con una cantidad sugerida que cubre 30 días de ventas (o el doble del mínimo). Con \"Armar compra\" se cargan todos en una compra nueva y ajustás lo que quieras.", soloDueno: true },
      { pregunta: "Me equivoqué en una compra, ¿cómo la anulo?", respuesta: "Abrí la compra en la pestaña Compras y tocá \"Anular compra\". Se descuenta el stock que sumó, el costo vuelve al anterior y, si se pagó, se anula el egreso. Si ya vendiste parte de esa mercadería, no se puede anular: corregí con un ajuste de stock.", soloDueno: true },
      { pregunta: "¿Los socios ven los precios?", respuesta: "Solo de los productos marcados con \"Mostrar el precio a los socios\", en su app (sin comprar). Nunca ven el costo ni el stock.", soloDueno: true },
    ],
  },
  {
    ruta: "/rutinas",
    titulo: "Rutinas",
    resumen: "Rutinas de entrenamiento para asignar a los socios o dejar disponibles para todos.",
    temas: [
      { pregunta: "¿Cómo creo una rutina?", respuesta: "Con \"Nueva rutina\": días, ejercicios del catálogo (con fotos), series, repeticiones, descanso y video opcional." },
      { pregunta: "¿Cómo se la doy a un socio?", respuesta: "Desde la ficha del socio, \"Asignar\". O marcá la rutina como \"Visible para todos los socios\" para que cualquiera la vea en su app." },
      { pregunta: "¿Puedo agregar ejercicios propios?", respuesta: "Sí, en la biblioteca de ejercicios del gimnasio, con su músculo para que cuente en la figura de músculos trabajados." },
    ],
  },
  {
    ruta: "/rutinas/[id]",
    titulo: "Editar rutina",
    resumen: "Los días y ejercicios de una rutina.",
    temas: [
      { pregunta: "¿Los cambios llegan a los socios que ya la tienen?", respuesta: "Sí: la ven actualizada la próxima vez que abren su app." },
      { pregunta: "¿Puedo imprimirla?", respuesta: "Sí, con el botón de imprimir arriba, para pegarla en la sala o dársela en papel." },
    ],
  },
  {
    ruta: "/rutinas/biblioteca",
    titulo: "Biblioteca de ejercicios",
    resumen: "Los ejercicios propios del gimnasio, con su video y músculo.",
    temas: [
      { pregunta: "¿Para qué sirve el músculo de cada ejercicio?", respuesta: "Para que cuente en la figura de músculos trabajados del socio. Sin músculo, el ejercicio no suma." },
    ],
  },
  {
    ruta: "/mensajes",
    soloDueno: true,
    titulo: "Mensajes",
    resumen: "Avisos para tus socios: feriados, clases nuevas, cambios de horario.",
    temas: [
      { pregunta: "¿Dónde lo ven los socios?", respuesta: "Siempre en su app, en Novedades (arriba del inicio). Además, si lo elegís, les llega como notificación a quienes la activaron y por email a quienes tienen email y no se dieron de baja de los avisos." },
      { pregunta: "¿Hay un límite?", respuesta: "Hasta 5 mensajes por día y 300 emails por mensaje. El resto de los socios lo ve igual en la app." },
      { pregunta: "¿Puedo borrar un mensaje?", respuesta: "Sí: deja de verse en la app. Las notificaciones y los emails que ya salieron no se pueden borrar." },
    ],
  },
  {
    ruta: "/reportes",
    soloDueno: true,
    titulo: "Reportes",
    resumen: "Ingresos, gastos, resultado mes a mes, cobros esperados, socios y horarios con más y menos gente.",
    temas: [
      { pregunta: "¿De dónde salen los números?", respuesta: "De los cobros y ventas no anulados y de las asistencias registradas, en el período y la sede que elijas." },
      { pregunta: "¿Qué es \"Renovaron\" en Mes a mes?", respuesta: "De las cuotas que vencían ese mes, cuántas se volvieron a pagar. Las que todavía están dentro de los días de gracia figuran \"a tiempo\" y no cuentan." },
      { pregunta: "¿Cómo se calculan los cobros esperados?", respuesta: "Con las cuotas mensuales y semanales que vencen en los próximos 30 días, al precio de lista del plan. \"Por recuperar\" son los que vencieron en los últimos 30 días y no renovaron." },
      { pregunta: "¿Puedo descargar los datos?", respuesta: "Sí: socios, caja, inventario y asistencias se exportan a Excel desde cada pantalla." },
    ],
  },
  {
    ruta: "/configuracion",
    soloDueno: true,
    titulo: "Configuración",
    resumen: "Datos del gimnasio, logo, avisos, planes, precios, descuentos, QR, sedes, usuarios y Mercado Pago.",
    temas: [
      { pregunta: "¿Cómo cambio el logo o el nombre?", respuesta: "En los datos del gimnasio. El logo se ve en el menú, el cartel del QR y la app del socio." },
      { pregunta: "¿Cómo activo los avisos de cuota por email?", respuesta: "Activalos acá: todos los días a las 9 se manda \"vence en N días\" y \"venció\" con tus textos. El socio puede darse de baja desde el mail." },
      { pregunta: "¿Qué son los días de gracia?", respuesta: "Los días después del vencimiento en que el socio todavía puede entrar." },
    ],
  },
  { ruta: "/configuracion/planes", soloDueno: true, titulo: "Planes", resumen: "Los planes de cuota: mensual, por clase, paquetes.", temas: [{ pregunta: "¿Cambiar el precio afecta a los que ya pagaron?", respuesta: "No: el nuevo precio se usa desde el próximo cobro." }] },
  {
    ruta: "/configuracion/precios",
    soloDueno: true,
    titulo: "Aumento de precios",
    resumen: "Subir (o bajar) varios precios a la vez.",
    temas: [{ pregunta: "¿Puedo programar el aumento?", respuesta: "Sí: elegí porcentaje, redondeo, qué planes o categorías y desde qué fecha. Ves una vista previa y lo podés cancelar mientras esté pendiente." }],
  },
  {
    ruta: "/configuracion/descuentos",
    soloDueno: true,
    titulo: "Descuentos",
    resumen: "Promociones que recepción elige al cobrar.",
    temas: [{ pregunta: "¿Qué tipos de descuento hay?", respuesta: "Porcentaje o monto fijo, para todos los planes o algunos, con vigencia opcional. Si el socio tiene un descuento fijo, también se aplica en su link de Mercado Pago." }],
  },
  {
    ruta: "/configuracion/qr",
    soloDueno: true,
    titulo: "Ingreso con QR",
    resumen: "El QR con el que los socios registran su llegada desde el celular.",
    temas: [
      { pregunta: "¿Cartel fijo o QR que cambia?", respuesta: "El cartel fijo se imprime y se pega en la entrada. El QR que cambia cada 30 segundos se muestra en una tablet o TV y evita que alguien lo use desde afuera." },
      { pregunta: "¿Qué hago si el QR se filtró?", respuesta: "Generá uno nuevo: el anterior deja de funcionar y hay que reimprimir el cartel." },
    ],
  },
  { ruta: "/configuracion/sedes", soloDueno: true, titulo: "Sedes", resumen: "Las sedes del gimnasio.", temas: [{ pregunta: "¿Qué se comparte entre sedes?", respuesta: "Socios (la cuota vale en todas), planes, precios y rutinas. Cada sede tiene su QR, caja, stock, asistencias y horarios." }] },
  { ruta: "/configuracion/usuarios", soloDueno: true, titulo: "Usuarios", resumen: "El personal con acceso al panel.", temas: [
    { pregunta: "¿Cómo agrego un empleado?", respuesta: "Con \"Invitar\": escribís su email y elegís el rol (Recepción, Profesor o uno que hayas creado). Te da un código para pasarle (podés mandarlo por WhatsApp). Esa persona entra a /unirse (o \"Unirme con un código\" en el ingreso), pone su email, el código y su contraseña, y queda en tu equipo. El código vale 7 días y una sola vez." },
    { pregunta: "Perdí el código o no le llegó", respuesta: "Invitalo de nuevo con el mismo email: se genera otro código y el anterior deja de servir. También podés cancelar una invitación pendiente." },
    { pregunta: "¿Qué hace el rol profesor?", respuesta: "Ve sus clases (anota socios y marca quién vino), arma y asigna rutinas, carga mediciones y ve las fichas de los socios. No cobra, no vende, no usa la caja, no registra llegadas ni edita socios, y no ve pagos." },
    { pregunta: "¿Cómo le cambio el rol a alguien?", respuesta: "En la tabla de usuarios, elegí el rol en la columna Rol. Si su nuevo rol no puede editar Clases, deja de estar a cargo de sus clases." },
    { pregunta: "¿Cómo elijo qué puede hacer cada rol?", respuesta: "En Configuración → Usuarios y roles, panel \"Roles y permisos\": tocá Editar en un rol y elegí, módulo por módulo, Sin acceso, Ver (mira pero no cambia nada) o Editar. Con \"Nuevo rol\" creás uno propio, por ejemplo Encargado. Los cambios se aplican enseguida. Configuración, usuarios, exportar y anular movimientos son siempre solo tuyos." },
  ] },
  { ruta: "/configuracion/mercadopago", soloDueno: true, titulo: "Mercado Pago", resumen: "Cobrar cuotas con link de pago.", temas: [{ pregunta: "¿Cómo lo conecto?", respuesta: "Con \"Conectar\" entrás a tu cuenta de Mercado Pago y autorizás. La plata va directo a tu cuenta; la cuota se acredita sola cuando el socio paga." }] },
  { ruta: "/configuracion/actividad", soloDueno: true, titulo: "Actividad", resumen: "Quién hizo qué en el sistema.", temas: [{ pregunta: "¿Qué queda registrado?", respuesta: "Cobros, ventas, anulaciones, cambios de precios y de socios, con usuario y hora. No se puede borrar." }] },
]

const patron = (ruta: string) => new RegExp("^" + ruta.replace(/\[[^\]]+\]/g, "[^/]+") + "/?$")

/** La sección de ayuda de una pantalla: la ruta exacta o la más cercana hacia arriba. */
export function ayudaDeRuta(pathname: string): SeccionAyuda {
  let ruta = pathname
  while (ruta) {
    const s = AYUDA.find((a) => patron(a.ruta).test(ruta))
    if (s) return s
    ruta = ruta.slice(0, ruta.lastIndexOf("/"))
  }
  return AYUDA[0]
}

/** Si el tema aplica al rol del usuario. */
export const visible = (t: TemaAyuda, esDueno: boolean) => (esDueno ? !t.soloRecepcion : !t.soloDueno)

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** Busca en todas las pantallas; devuelve cada tema con la pantalla a la que pertenece. */
export function buscarAyuda(texto: string, esDueno: boolean): (TemaAyuda & { seccion: string })[] {
  const palabras = normalizar(texto).split(/\s+/).filter((p) => p.length > 1)
  if (!palabras.length) return []
  // Raíz corta para que "anular" encuentre "anulo" y "cobros" encuentre "cobro".
  const raices = palabras.map((p) => (p.length > 4 ? p.slice(0, Math.max(4, p.length - 2)) : p))
  return AYUDA.filter((s) => esDueno || !s.soloDueno).flatMap((s) =>
    s.temas
      .filter((t) => visible(t, esDueno))
      .filter((t) => {
        const hay = normalizar(`${s.titulo} ${t.pregunta} ${t.respuesta}`)
        return raices.every((p) => hay.includes(p))
      })
      .map((t) => ({ ...t, seccion: s.titulo })),
  ).slice(0, 20)
}
