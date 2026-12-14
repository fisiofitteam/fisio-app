# Reto RECUPERA · enero 2027

El participante se registra una sola vez y llega a su bienvenida. Ve las tres actividades futuras con candado; las ya abiertas permanecen disponibles. El bloqueo se comprueba en el servidor tanto al entregar contenido como al aceptar respuestas.

## Accesos

- Enlace para compartir desde Instagram o WhatsApp: `/reto-recupera/registro`. La landing muestra el formulario cuando se abren las inscripciones. Al entrar con una inscripción activa muestra la confirmación y el acceso al grupo.
- Acceso de participantes: `/reto-recupera`. La bienvenida permite volver a abrir la invitación.
- Prueba del registro: `/reto-recupera/preview/registro` para dirección y Head Success. Usa una identidad de ejemplo y simula la confirmación sin guardar datos, enviar mensajes, abrir el grupo ni sumar clics.
- Dirección / Head Success: `/fisio/marketing-interactivo/lanzamientos`, también en Marketing interactivo → Lanzamientos.
- Vista previa: `/reto-recupera/preview`. Requiere el mismo permiso del equipo; las respuestas de prueba solo viven en la pestaña. Los controles de fecha no se aceptan en las API del participante.

## Calendario fijo de esta edición

| Contenido | Apertura (Europe/Madrid) |
| --- | --- |
| Bienvenida | Inmediatamente tras la inscripción |
| Tu punto de partida | 11 enero 2027, 00:00 |
| Lo que estás echando de menos | 12 enero 2027, 00:00 |
| Tu vuelta al box | 13 enero 2027, 00:00 |
| Clase | 14 enero 2027, 19:30 |

Las fechas incluyen el desplazamiento UTC explícito del invierno peninsular. El cliente consulta el estado cada 30 segundos y al recuperar el foco. No requiere cron para desbloquear.

## Antes de abrir captación

1. Revisar la vista previa en Registro, Lunes, Martes, Miércoles y Clase.
2. Añadir los cuatro vídeos desde el panel: bienvenida y una introducción por actividad. Se admiten YouTube, Vimeo, Loom, Google Drive y MP4/WebM HTTPS. Los vídeos externos se cargan al pulsar reproducir.
3. Añadir el enlace de la clase.
4. Pegar el enlace de invitación del grupo de WhatsApp de esta edición y guardar la configuración. Solo se muestra a inscritos. Sin enlace la confirmación dirige a la bienvenida.
5. Activar «Inscripciones abiertas» cuando empiece la captación. El formulario público permanece cerrado hasta entonces. Las automatizaciones de Instagram y los envíos por WhatsApp se configuran aparte.

El panel cuenta los inscritos que han pulsado la invitación al menos una vez, incluso si lo han hecho en varias pantallas. El clic se registra en segundo plano y puede perderse si falla la red. No mide altas en WhatsApp.

## Métricas y preparación de la clase

- «Métricas» cuenta las cargas de la página de registro durante la captación. El middleware comprueba la navegación HTML y descarta las peticiones HEAD, las precargas, las actualizaciones internas de Next y los rastreadores conocidos. Las vistas previas, el equipo con sesión, los inscritos identificados y el registro cerrado quedan fuera.
- El servidor incrementa dos contadores por campaña en una sola operación atómica. Las visitas incluyen las recargas. Para estimar visitantes, la página guarda una marca de valor constante 1, con ruta limitada a la landing y caducidad fija al terminar enero de 2027. Se respeta un rechazo anterior sin colocar la marca. Las visitas se contabilizan incluso si se bloquea el almacenamiento. Distintos navegadores, el bloqueo de cookies o las pestañas simultáneas pueden alterar la estimación. No se asigna un identificador individual.
- Opt-in estimado = altas desde el formulario de la landing ÷ visitantes estimados. El origen se guarda al crear la inscripción, sin atribuir de nuevo altas existentes. No se cruza la marca con cuentas ni respuestas. Se muestra un guion cuando falta el denominador o hay más altas que visitantes estimados. El recuento empieza al abrir las inscripciones de esta edición y se mantiene separado de la antigua tabla LaunchVisit, sin datos de captación anteriores.
- La participación usa todos los inscritos. La primera respuesta guardada cuenta como inicio y la última versión marca si se completó la actividad. Editar y dejar un borrador vuelve a situarla en curso. Una actividad futura aparece pendiente de apertura.
- «Preparar la clase» en `/fisio/marketing-interactivo/lanzamientos?vista=clase` analiza actividades completadas. El filtro por movimiento requiere que esté completada la primera. Cada porcentaje se calcula sobre quienes respondieron esa pregunta. Una pregunta de selección múltiple puede superar el 100 % al sumar opciones.
- Las preguntas del jueves se agrupan por palabras clave, con posibles coincidencias en varios temas. El buscador ignora tildes y mayúsculas. Se pueden consultar otras respuestas abiertas y los campos «Otro». La lectura devuelve ocho textos cada vez, sin identificadores de cuenta. El contenido puede incluir referencias personales. El equipo debe utilizarlo para preparar ejemplos, sin proyectar las respuestas originales.
- Configuración y participantes se mantienen en sus pestañas. El panel de métricas no solicita la lista de nombres ni los textos.

## Cuentas, datos y permisos

- Las cuentas nuevas tienen email y contraseña (mínimo 12 caracteres), sesión de 90 días con token aleatorio hasheado, recuperación de contraseña y consentimiento explícito para las respuestas de salud.
- Una cuenta existente de paciente o del adaptador puede usar su contraseña habitual; un paciente que entra por código puede abrir su acceso habitual en otra pestaña y volver al reto. No se crea una nueva contraseña para las cuentas vinculadas.
- Una sesión ya iniciada de paciente o del adaptador permite inscribirse directamente. El acceso al reto no crea sesiones de paciente ni habilita servicios de pago.
- Los borradores se guardan automáticamente. Cada actividad lleva una revisión; dos pestañas no pueden sobrescribir silenciosamente una respuesta. Los errores de red mantienen el borrador en pantalla y permiten reintentar.
- «Mi resumen» muestra únicamente lo escrito por el participante. No genera diagnósticos ni recomendaciones clínicas automáticas.
- Respuestas y progreso son visibles solo para el propio participante y dirección / Head Success. Las API de equipo no forman parte de la allowlist pública.
- No se envían respuestas a IA, ni se suscribe a publicidad. Los únicos correos nuevos son recuperación de acceso solicitada por el usuario.

## Despliegue

`npm run build:prod` incluye `test:launch` y la migración aditiva `scripts/sql/launch-recupera.sql`. La migración solo se ejecuta en Vercel production. Crea las tablas del reto, incluida LaunchAudience para los totales de la página, y añade el origen del registro y la marca del clic en WhatsApp a LaunchEnrollment.

La configuración se guarda en `LandingConfig`, clave `launch-recupera-2027`. El identificador de campaña es `recupera-enero-2027`. No se reutiliza el identificador de una edición que ya tenga participantes para otra campaña.

Validación: `npm run test:launch` cubre consentimientos, alta, reutilización de cuentas, sesiones y recuperación, aislamiento entre participantes, medianoche peninsular, recuperación de actividades pasadas, clase, validación de respuestas, conflictos de escritura y permisos del equipo. Las pruebas utilizan almacenamiento aislado y bloquean conexiones HTTP y correo reales.
