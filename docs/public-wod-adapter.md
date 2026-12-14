# Adaptador público de WODs · Hombro

Herramienta para personas externas: acceso permanente por compra única de 27 € o mediante el enlace/código gratuito de Hombro Antifrágil. No hay prueba gratuita en el lanzamiento; la opción de siete días queda desactivada en el panel. Entrada: `/adaptador-wod`. Gestión: `/fisio/marketing-interactivo/lead-magnets/adaptador-wod`, enlazada desde Marketing interactivo → Lead magnets. WhatsApp reutiliza el número ya configurado para el autotest de hombro.

## Recorrido

Perfil con nombre, teléfono, email, contraseña, consentimiento sanitario, situación del hombro, cinco familias de ejercicios de hombro (overhead, empuje vertical, empuje horizontal, gimnásticos de empuje y de tracción), equipo disponible y objetivo. El consentimiento comercial es opcional y separado. Se guarda un perfil externo, sin crear pacientes ni asignar niveles clínicos del servicio.

El usuario indica semáforo y dolor previo, pega un WOD o sube foto/captura, revisa el texto y obtiene una propuesta por línea. Los movimientos no reconocidos o ambiguos se conservan y piden aclaración. Las respuestas sobre variantes ya toleradas se calibran con las descripciones de los niveles de la biblioteca. El servidor lee `MovementCategory` / `CategoryLevelRule` en cada adaptación y conserva sustitución, carga/volumen y observación del equipo. No convierte porcentajes a kilos ni inventa equivalencias. El autotest de cuatro pruebas existente es opcional y no diagnostica ni desbloquea cargas.

Cada WOD conserva su perfil de partida, entrada, resultado y versión del motor. El registro posterior recoge dolor, respuesta general, esfuerzo opcional y, por ejercicio, si hizo lo propuesto, otra variante/dosis o lo omitió y si hubo molestias. La respuesta del día siguiente se habilita tras 18 horas desde el primer registro de finalización. El historial es paginado y persiste entre visitas.

## Regla de ajuste inicial

El punto de partida por familia está en `lib/public-wod/calibration.ts`, transcrito de las orientaciones de nivel existentes a preguntas sobre variantes toleradas. Se resuelve el número de nivel de su nombre, no su campo `order` (hay saltos en la biblioteca). No se crea una ficha de paciente ni se atribuye un diagnóstico. Las reglas se leen en vivo: la interfaz no copia las sustituciones del catálogo.

- Cada movimiento conserva el nivel y la regla utilizados en su resultado, además del perfil de partida.
- Una recomendación habitual del profesional permite continuar. Una prohibición concreta se aplica al grupo seleccionado; una pausa explícita de entrenamiento o señales de alarma mantienen el bloqueo pertinente.
- El semáforo rojo, dolor previo ≥5 o un autotest molesto relevante reducen un escalón para ese entrenamiento; verde no concede un ascenso.
- El dolor marcado reduce un paso solo en ese movimiento realizado como se propuso. Un empeoramiento general reduce por prudencia los movimientos realizados, sin atribuirles causalidad.
- Tres registros favorables con respuesta al día siguiente permiten recuperar un paso, sin superar lo que el usuario declaró tolerar. Los cortes de dolor del módulo `learning.ts` siguen siendo parámetros del producto, no un protocolo clínico validado.
- Se utiliza la identidad `library:<movementId>` para conservar el aprendizaje de ese movimiento al cambiar su variante. Las sesiones marcadas como cambiadas u omitidas no cuentan para progresar. Los registros del motor anterior se conservan y no se reinterpretan como niveles de biblioteca.
- Las respuestas «no sé» y «me molesta incluso la variante más sencilla» piden aclaración solo para esa familia. El resto del WOD sigue disponible.
- Los niveles de rodilla y lumbar no se aplican por defecto desde un cuestionario de hombro. Los movimientos de esas familias conservan la variante habitual, con indicación de tolerancia; no reciben un nivel clínico ajeno.
- Si falta un nivel esperado o una regla bloquea sin sustitución, se informa en esa línea; no se inventa una alternativa.

Al cambiar las orientaciones/descripciones de un nivel, revisar también la pregunta correspondiente en `calibration.ts`. La calibración inicial usa el criterio de producto solicitado por dirección y necesita seguimiento clínico de sus resultados.

## Inicio y uso en la app

Tras entrar se muestra Inicio con cuatro botones grandes, siguiendo la pantalla de pacientes: Adaptar WOD, Mis sensaciones, Mi historial y Mi perfil. Mis sensaciones abre el registro pendiente; cada sección permite volver al inicio sin un submenú de pestañas. Se conserva la guía de tres pasos. Las tarjetas de adaptación muestran la propuesta, dosis y observaciones; el motivo técnico sigue guardado para el equipo, pero no se muestra en el resultado público. La descarga de iPhone enlaza a la ficha oficial de FisioFit App. Android conserva acceso web.

La puerta pública `/adaptador-wod/entrar`, enlazada desde la pantalla inicial de la app, permite entrar con email y contraseña o solicitar un cambio de contraseña por correo. El registro recoge estas credenciales al terminar el cuestionario. No utiliza las credenciales de pacientes. La sesión pública válida redirige desde la raíz al adaptador en aperturas posteriores. No requiere cambios del binario nativo ni comparte automáticamente cookies entre Safari y la app: cada dispositivo tiene su propia sesión.

La descarga oficial de iPhone aparece destacada antes de entrar y en Inicio. La guía explica abrir FisioFit App → Adaptador de WODs → iniciar sesión. Android muestra los pasos de Chrome para añadir el acceso directo a la pantalla de inicio. Dentro de la app nativa se oculta la tarjeta de instalación.

Quienes tenían un perfil anterior conservan su enlace hasta crear una contraseña desde Inicio o Mi perfil. La operación mantiene el mismo identificador, historial y licencia, y revoca el enlace antiguo. El formulario de entrada conserva la recuperación de perfiles anteriores. Nunca se fusionan perfiles por teléfono o email.

La vigilancia de la respuesta posterior/al día siguiente y la reducción de repeticiones/ritmo o el aumento de descansos se apoyan de forma general en [NHS Inform: ejercicios de hombro](https://www.nhsinform.scot/illnesses-and-conditions/muscle-bone-and-joints/arm-shoulder-and-hand-problems-and-conditions/exercises-for-shoulder-problems/). Las señales de consulta se contrastaron con [NHS: dolor de hombro](https://www.nhs.uk/symptoms/shoulder-pain/). Estas fuentes no validan este algoritmo ni sus sustituciones para WODs.

## Acceso, datos y costes

Email normalizado y único para el acceso; contraseña de 12–128 caracteres, almacenada con scrypt (N=32768, r=8, p=3), sal aleatoria individual y comparación constante. Las respuestas API no incluyen claves ni hashes. Las sesiones tienen tokens aleatorios de 256 bits, solo su hash en base de datos, cookie HttpOnly/SameSite Strict/Secure y caducidad de 180 días. La licencia permanente no evita la caducidad de la sesión. Cerrar sesión revoca solo la sesión actual.

El cambio de contraseña usa un enlace de un solo uso, válido durante 30 minutos, con clave en el fragmento retirada de la barra al abrirlo. Se guarda únicamente su hash y se revocan todas las sesiones al canjearlo. La respuesta a la solicitud no confirma si existe el email; hay cuotas por IP/email. Requiere `RESEND_API_KEY` y un remitente verificado (`EMAIL_FROM`). No se envían respuestas clínicas en ese correo. Los perfiles anteriores sin contraseña mantienen el flujo privado de recuperación hasta actualizar su acceso.

Se utilizan tablas `PublicWodProfile`, `PublicWodEntry`, `PublicWodSession` y `PublicWodRateLimit`, separadas de pacientes. Validación estricta, comprobación de origen, pertenencia de cada WOD, límites de cuerpo y cuotas duraderas contra abuso. No se registra contenido sanitario ni claves en logs. Hay borrado propio y por CEO, con cascada del historial, y eliminación de perfiles sin acceso permanente a los 180 días de inactividad mediante cron autenticado. Las licencias permanentes y su historial no caducan por inactividad.

Equipo comercial: métricas y seguimiento; contacto disponible con opt-in o petición de ayuda. Equipo sanitario/dirección: acceso al detalle y contacto para atención. Un clic en WhatsApp se registra como clic, no como conversación ni como consentimiento comercial. Los únicos emails automáticos de este flujo son los enlaces de recuperación que solicita el propio usuario; no se envían campañas ni WhatsApps.

Las fotos pasan por el lector de WODs existente (Anthropic); el adaptador no almacena la imagen. Se comprime en el dispositivo y se limita en servidor. Debe estar disponible `ANTHROPIC_API_KEY`. Sin proveedor se mantiene entrada manual. No hay contador de créditos de uso; las cuotas son contra abuso.

## Acceso permanente y cobro (3 de diciembre de 2026)

- `trialDays` vale 0 por defecto: registrarse no permite adaptar hasta pagar o canjear el código. Dirección puede activar 7 días desde el panel; `trialStartedAt` fija entonces el límite exacto en servidor. La migración fija el punto de partida de los perfiles preexistentes, pero no concede una prueba mientras `trialDays` sea 0. La prueba no recoge tarjeta ni genera cobros al terminar.
- Sin acceso activo, `/adapt` y `/from-image` devuelven 402. Historial, feedback, privacidad y contacto siguen accesibles.
- La configuración vive en `LandingConfig`, clave `public-wod-access`. La restricción está desactivada hasta configurar Stripe y activarla desde el panel de dirección.
- Dirección configura el enlace público de invitación y recibe un enlace privado `#comunidad=…`. Su clave aleatoria de 256 bits y un código alternativo de 48 bits aleatorios no aparecen en el HTML ni en la configuración pública; se retira de la barra y se canjea en servidor con email de recuperación. Concede acceso permanente, no verifica pertenencia y puede reenviarse. No exige renovación ni intervención del equipo.
- Stripe Checkout en modo `payment`, producto propio y precio total fijo de 2700 céntimos EUR. No hay suscripción ni cupones generales aplicables a otros productos. Los datos clínicos no se envían a Stripe.
- El webhook firmado y la confirmación de retorno comparten el mismo verificador. Exige importe, moneda, propietario, estado pagado y sesión creada por nuestro servidor. Consulta también el PaymentIntent y su cargo. Es idempotente y nunca activa por visitar una URL de éxito.
- Devolución completa o disputa desactiva el acceso comprado; un webhook de pago repetido no lo reactiva. El acceso gratuito independiente de comunidad permanece. No se producen reembolsos automáticamente.
- La recuperación por email no revela si existe un perfil en la respuesta, tiene cuotas por IP/email, caduca a los 30 minutos y se canjea de forma atómica una sola vez.
- El panel prepara el producto/precio y añade solo los eventos necesarios al webhook existente, conservando el resto. Requiere `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` y `RESEND_API_KEY` ya utilizados por la app.

## Activación

1. Desplegar con el comando habitual `npm run build:prod`.
2. Como CEO, abrir Marketing interactivo → Lead magnets → Adaptador de WODs y pulsar **Preparar almacenamiento** si aparece. Ejecuta únicamente las migraciones aditivas y repetibles de este módulo. Alternativa de operador: `scripts/migrations/20261125-public-wod.sql` en PostgreSQL.
3. Aplicar también `scripts/migrations/20261203-public-wod-access.sql` antes de desplegar esta ampliación. Aplicar además `scripts/migrations/20261211-public-wod-accounts.sql` antes de desplegar el acceso con contraseña. El botón de almacenamiento incluye las tres migraciones.
4. Como CEO, abrir **Acceso y venta**, guardar la invitación a Hombro Antifrágil y activar el acceso. Copiar el enlace gratuito permanente para la descripción de la comunidad; no publicarlo en la landing.
5. Verificar `CRON_SECRET` para la tarea diaria de caducidad y `ANTHROPIC_API_KEY` para OCR; ambas son configuraciones usadas por la app.
6. Hacer un recorrido con datos ficticios, incluyendo foto real de pizarra, registro y siguiente propuesta. Revisar textos y reglas clínicas antes de difundir el enlace a público.

No ejecutar `prisma db push` sobre producción para esta entrega. La migración nueva no modifica tablas de pacientes. Retirar las rutas de entrada revierte la disponibilidad sin borrar registros; las tablas pueden conservarse.

## Verificación de esta entrega

- `node --import tsx scripts/test-public-wod.ts`: reglas de biblioteca, calibración por ordinal, BMU, indicaciones profesionales delimitadas, aprendizaje por movimiento, acceso privado en app y validación.
- `node --import tsx scripts/test-public-wod-api.ts`: origen, autenticación, pertenencia, duplicados, consentimiento, acceso por rol, feedback diferido y revocación/borrado.
- Regresión: scripts `test-wod-readiness-api.ts`, `test-wod-readiness-rules.cjs` y `test-wod-readiness-client.cjs` existentes.
- Migración ejecutada dos veces y borrado en cascada comprobado en PostgreSQL local aislado (PGlite).
- Navegador sobre Next + base aislada: alta, WOD, dolor previo/posterior, thruster marcado como molesto, siguiente propuesta ajustando solo thruster y persistencia tras recarga.
- Compilación de producción completada. El chequeo TypeScript global conserva errores ajenos preexistentes; no aparecen diagnósticos en los archivos nuevos.
- El 3 de diciembre se verificó en producción una captura sintética con el proveedor real: lectura correcta, adaptación, feedback, ajuste solo del thruster marcado, recuperación del historial y borrado. No era una foto manuscrita y no se usaron datos de pacientes.
- `node --import tsx scripts/test-public-wod-access.ts`: frontera de siete días, permanencia, validación de pago, reintentos, devoluciones/disputas, replay y acceso gratuito independiente. Los cargos reales no se ejecutan en estas pruebas.

- `node --import tsx scripts/test-public-wod-accounts.ts`: alta, duplicados, sesiones independientes, compatibilidad de perfiles previos, reset de un solo uso, caducidad, revocación y cuotas. Persistencia y correo simulados; red y SDK real de correo bloqueados en la prueba.
- `node --import tsx scripts/test-public-wod-entry.ts`: entradas públicas y protección de rutas de equipo.

## Vídeos y revisión de seis entrenamientos (11 diciembre 2026)

Dirección configura cuatro tarjetas en Marketing interactivo → Lead magnets → Adaptador WOD → Vídeos y acompañamiento. Cada una tiene activación, condición (entrada, primera adaptación, primer feedback o revisión igual/peor), título, texto, vídeo opcional y botón. Sin vídeo se muestra la explicación con su botón. Se admiten YouTube, Vimeo, Loom y archivos HTTPS MP4/WebM; los reproductores se cargan al pulsar y no se reproducen automáticamente. No se aceptan iframes arbitrarios.

Las tarjetas se presentan automáticamente una vez por perfil y se guardan en `PublicWodProfile.guidanceJson`, compartido entre dispositivos. Se pueden cerrar y volver a consultar desde Ayuda y vídeos. Los cambios de contenido no vuelven a lanzar avisos ya vistos. `LandingConfig.public-wod-guidance` contiene la configuración; únicamente dirección puede editarla.

La revisión cuenta seis WODs distintos realizados, con resultado utilizable, dolor posterior, respuesta y dolor del día siguiente completos y al menos 18 horas desde finalizar. Reintentos/ediciones del mismo WOD, sesiones omitidas y registros incompletos no incrementan el contador. Se recorre todo el historial paginado hasta seis, sin limitarse a las 20 entradas visibles. Se pregunta cómo percibe la persona su evolución: Mejor / Igual / Peor. Igual o Peor habilita una tarjeta amarilla con consulta opcional. Es una revisión de experiencia declarada, sin diagnóstico automático ni cambio de niveles. Se puede posponer y reabrir, o editar la respuesta. No se repite automáticamente cada seis sesiones.

La respuesta se guarda con fecha y solo se expone al equipo sanitario/dirección en el detalle del perfil. Responder no concede consentimiento comercial ni marca una solicitud de contacto. Se conserva el comportamiento del botón de WhatsApp, que registra el clic.

Antes del despliegue aplicar `scripts/migrations/20261211-public-wod-guidance.sql`. Es aditiva e idempotente y está incluida en Preparar almacenamiento. No cambia fichas de pacientes ni registros anteriores.

Verificación: `node --import tsx scripts/test-public-wod-guidance.ts` cubre elegibilidad, registros incompletos, paginación, límites por propietario, repetición/edición, concurrencia, desactivación, permisos y validación de vídeos. Las pruebas no envían comunicaciones ni modifican datos reales.
