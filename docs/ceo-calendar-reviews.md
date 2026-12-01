# CEO IA: revisiones de dirección por calendario

30 de noviembre de 2026. Cambio solicitado por el fundador: menos navegación y ruido diario; dirección semanal, mensual y trimestral. Mantiene el presupuesto de 10 USD/mes, las restricciones de fuentes y la aprobación humana.

## Experiencia de uso

El inicio de CEO IA muestra Semana, Mes y Trimestre. Cada vista selecciona un periodo natural cerrado, conserva su fotografía y compara con el periodo natural inmediatamente anterior. Presenta lectura del CEO, cuatro indicadores, tres cambios destacados y hasta tres recomendaciones. Las propuestas nuevas incluyen siguiente paso, responsable sugerido y criterio para comprobar su resultado. Los informes anteriores siguen siendo legibles sin esos campos; nunca se inventan retroactivamente. Cada recomendación enlaza a sus decisiones de origen; aprobar sigue siendo un registro, no un ejecutor.

Cuatro accesos principales: Revisiones, Decisiones, Hablar con el CEO y Objetivos. Equipo, encargos, memoria, experimentos, finanzas, auditoría e históricos quedan en un menú desplegable. El archivo antiguo y el buzón externo siguen disponibles. Las decisiones muestran por defecto el último cierre del CEO y las registradas por el fundador; el historial y las propuestas departamentales se pueden desplegar.

## Programación real

- Semanal: lunes, desde las 08:00 de Madrid; cubre lunes a domingo anteriores.
- Mensual: día 1, desde las 08:00; cubre el mes natural anterior, de cualquier duración.
- Trimestral: 1 de enero, abril, julio y octubre, desde las 08:00; cubre el trimestre natural anterior.

El cron existente del producto revisa la cola cada hora, en el minuto 35. La hora indicada es el inicio permitido, no una garantía de publicación a las 08:00. Procesa hasta ocho encargos dentro del tiempo permitido; el CEO publica después de las dependencias. Ante fallos, el panel muestra reintentos explícitos, conservando el límite de tres intentos y el coste. No hay reintentos de pago silenciosos.

Cada periodo tiene una clave idempotente y sus seis departamentos activos, seguidos por una síntesis. Los departamentos o el CEO pausados no se activan automáticamente. Se conservan encargos manuales y conversaciones entre revisiones. Los campos históricos de cadencia en horas permanecen almacenados por compatibilidad, pero dejan de gobernar el programa automático.

El arranque automático toma cierres con fecha de preparación desde el 30/11/2026: semana 23–29/11, noviembre desde el 1/12 y T4 desde el 1/1/2027. No genera de golpe meses o trimestres anteriores. Pueden prepararse manualmente desde el selector. No se aceptan periodos abiertos ni fechas que no coincidan con su inicio natural.

Se retiran únicamente encargos automáticos antiguos en cola o bloqueados (`origin=schedule`). No se borran ejecuciones, decisiones, costes ni encargos del fundador. No se cancela una llamada en curso.

## Fuentes, comparaciones y alcance

Los agentes y los objetivos consultan agregados actuales directamente; ya no dependen de que exista un informe diario reciente. Se reutiliza el cálculo de negocio por intervalo exacto, con límites en Europe/Madrid y cambios de horario incluidos. No se suman ventanas móviles ni tasas de informes diarios para construir meses o trimestres.

Las cifras del periodo se distinguen de saldo, capacidad, equipo configurado y previsiones actuales, guardadas al preparar la revisión. No se reconstruye un saldo histórico de cierre que no esté disponible. Se mantienen las limitaciones de conciliación y margen: cierre de dirección no equivale a cierre contable certificado. No se comparan objetivos móviles de 30 días con el total de una semana, un mes o un trimestre. Sin muestra comercial resuelta, una tasa queda no disponible, no en cero.

Los indicadores de contenido son acumulados de publicaciones cuya medición se actualizó en el intervalo; no se presentan como alcance único ni crecimiento medido durante ese intervalo. La evidencia y sus límites están desplegables bajo el resumen.

## Canal anterior y coordinación

El POST autenticado de informes del bot externo reconoce las entregas válidas con `published:false` y `daily_publication_retired`, sin crear un nuevo informe ni una notificación diaria. El GET de métricas declara la nueva política. Los permisos y los canales de lectura/intercambio se conservan. Las notificaciones nuevas se deduplican por consejo y enlazan al periodo correspondiente.

No se cambia la automatización de vigilancia/coordinación AUT-001 ni su horario, alcance o permisos. El motor de producto es independiente.

## Verificación y despliegue

Sin migración de base de datos: se reutilizan tareas, ejecuciones, memoria, notificaciones y auditoría existentes.

Pruebas: semanas/meses/trimestres, meses cortos/bisiestos, cambios de hora, cambio de año, preparación desde las 08:00, idempotencia, propagación del periodo a los siete agentes, dependencia del CEO, aislamiento por fundador, pausas, rechazo de futuros, retiro selectivo de tareas antiguas, fuentes actuales para objetivos, retiro de publicación diaria, límites de previews y referencias de decisiones. Se mantienen las suites de seguridad/presupuesto del motor y navegación histórica.

La validación con datos reales se realiza después del despliegue; no se confunde con estas pruebas sintéticas. La comprobación TypeScript global mantiene errores anteriores fuera de este módulo.

Para revertir, restaurar el código anterior conserva todos los datos e históricos. No hay migraciones destructivas. Las revisiones creadas quedan identificadas por su origen `period_review` y su clave de calendario.

La primera prueba real completó los siete análisis del 23–29/11. Detectó una afirmación de capacidad «sin cambios» sin comparación histórica y restos de instrucciones técnicas en el texto. El control de calidad rechaza esa afirmación sin un dato anterior; el original permanece auditado. Se exige un contrato más concreto para propuestas nuevas y se limpia la presentación de marcadores técnicos, conservando las referencias estructuradas.

La segunda prueba mostró la variante «capacidad estable» y nombres de indicadores en inglés. El mismo control cubre ahora estabilidad y tendencias sin dato anterior; la presentación traduce las claves exactas a sus etiquetas de negocio sin modificar cifras ni referencias estructuradas.

## Síntesis parcial ante un rechazo de evidencia

Si el CEO o un departamento de un cierre introduce afirmaciones rechazadas, se conservan únicamente secciones completas que pasan las mismas comprobaciones. Una propuesta inválida se retira entera, sin corregir su cifra ni inventar otra. Si falla el resumen, se sustituye por un aviso neutro y los indicadores siguen visibles. El resultado se etiqueta como síntesis parcial; no se presenta como un análisis íntegro. El original rechazado, sus costes y los apartados omitidos permanecen auditados.

Se crea una ejecución derivada sin llamada ni coste adicional y solo propuestas pendientes de decisión. No se rebaja la validación, no se reinician los tres intentos, no se modifican decisiones aprobadas ni se ejecutan operaciones. La recuperación exige cierre del mismo fundador, fallo de evidencia, original conservado, periodo coincidente y dependencias terminadas. Los fallos anteriores ofrecen un botón para esta misma recuperación; los nuevos cierres la intentan automáticamente tras el rechazo.

## Incidencia CMO del cierre de noviembre (1/12/2026)

El CMO agotó tres intentos por porcentajes sin respaldo en su evidencia (38 % y, en un intento, 80 %). La síntesis del CEO quedó bloqueada por esa dependencia. La recuperación parcial inicial solo admitía al CEO; desde esta corrección se aplica también a los departamentos de cierres naturales.

Cada recuperación valida y conserva únicamente las fuentes del propio rol, guarda la memoria en su departamento, mantiene el autor y el coste del original, y no reinicia intentos ni llama de nuevo al proveedor. El CEO recibe el informe parcial con sus limitaciones. El panel permite recuperar el departamento pendiente, distingue «Listo · informe parcial» y avisa cuando la síntesis utiliza un departamento parcial. Los fallos dejan de mostrarse como trabajo simplemente en curso.

Se refuerza la instrucción para no usar porcentajes de memorias o informes anteriores como evidencia actual, ni inventar metas numéricas en criterios de éxito. Las pruebas reproducen el bloqueo mensual, la recuperación tras tres intentos, el aislamiento de evidencia y memoria del CMO, y la continuación de la síntesis del CEO sin repetir los demás departamentos. No se modifican fuentes, permisos, presupuesto, validación de gastos ni la automatización de coordinación.
