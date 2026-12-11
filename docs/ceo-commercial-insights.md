# Análisis comercial cualitativo del CEO · 11 diciembre 2026

El motor solo consumía recuentos de ventas y renovaciones, aunque `CallSummary` ya guardaba el análisis comercial de las transcripciones. Esta implementación conecta ese trabajo existente con CSO, CXO y CEO y añade casos identificables exclusivamente en el panel privado del fundador.

## Comportamiento publicado por este cambio

- CSO recibe motivos categorizados en CRM y temas de objeciones, motivaciones, fortalezas, debilidades, mejoras y próximos pasos comerciales. CXO recibe los temas comerciales de llamadas de renovación. CEO recibe ambos y sus conclusiones departamentales.
- Los cierres nuevos semanales, mensuales y trimestrales, así como los encargos/conversaciones que recogen evidencia actual, utilizan estas fuentes automáticamente.
- En Revisiones aparece «Por qué se gana o se pierde»: ventas/renovaciones, resultado, buscador por nombre o referencia, cobertura, patrones contrastados y casos desplegables. No se añade otra pestaña principal.
- Un cierre ya publicado se puede ampliar con «Analizar llamadas con el equipo»: tres encargos persistentes (CSO, CXO, CEO con dependencias), idempotentes por periodo y versión. No borra el informe anterior. Reintentos y recuperaciones parciales conservan auditoría y consumo. Las propuestas siguen pendientes de decisión humana.
- El presupuesto compartido de 10 USD/mes no cambia. La consulta y clasificación determinista no llaman a modelos. No se regeneran transcripciones ni análisis Sonnet.

## Fuentes, cohortes y atribución

Ventas: `Lead.status in (won,lost)` por `decidedAt`, igual que los indicadores de cierre. Motivo confirmado significa únicamente la categoría comercial que registró el equipo: precio, no encaja, sin respuesta u otro. Las objeciones del análisis IA no se convierten en motivo confirmado.

Renovaciones: se reutiliza `getRenewalActivityInPeriod`, conservando las reglas del producto: renovación por decisión del siguiente periodo y pérdida por vencimiento sin continuación registrada. Se añade `sourceId` a su resultado para referencias estables sin cambiar el cómputo. Una pérdida por vencimiento no prueba un rechazo explícito.

La llamada candidata de renovación es la última anterior a la fecha del evento, dentro de 45 días, del mismo cliente y exclusivamente de tipo `renewal`; nunca `optimization`. No se reutiliza una misma llamada para varios eventos de la cohorte. La asociación es temporal, no contractual, y se indica tanto al modelo como al fundador. Las llamadas posteriores o ambiguas no se atribuyen como prueba. El resultado registrado prevalece sobre la interpretación IA; discrepancias se muestran.

## Privacidad y límites de interpretación

`commercial-source.ts` usa `select` explícitos: salesKeyPoints/coachingKeyPoints y metadatos de análisis. Nunca consulta transcriptText, clinicalSummary, clinicalKeyPoints, notas libres, formularios, contacto ni resumen mixto legacy.

`commercial-insights.ts` proyecta únicamente una taxonomía comercial fija mediante reglas deterministas. No sale texto libre del origen: ni citas, ni nombres, ni datos clínicos mezclados accidentalmente en un análisis, ni instrucciones. Las categorías describen temas mencionados, no demuestran causalidad. No es una interpretación semántica completa: sinónimos no cubiertos y puntos fuera de taxonomía quedan sin clasificar y se declaran. El análisis original permanece intacto en su módulo.

Se cuentan casos completos del periodo; el contexto del modelo incluye hasta 12 patrones y 4 casos de ejemplo por departamento, con cantidades omitidas explícitas. Se contrastan temas presentes en ganadas y perdidas, sin sumar categorías como personas únicas. Las referencias V-/R- son hashes estables de registros comerciales; los nombres se resuelven en un segundo paso SOLO en el endpoint del fundador. No se guardan nombres en evidenceJson ni se transmiten al modelo.

El segundo filtro `scopeEvidence` reserva esta información a CSO, CXO y CEO: CMO/CFO conservan sus métricas numéricas, sin recibir casos. Se rechazan referencias de casos inventadas en los informes. La API `/api/ceo/commercial` exige el fundador exacto, bloquea previews, valida periodos y devuelve `private, no-store`; no admite seleccionar otro fundador.

La lista muestra registros actuales del periodo y puede incorporar correcciones tardías. Cada ejecución conserva su evidencia histórica. Los informes antiguos no se presentan como regenerados ni como si ya hubieran incorporado estas fuentes.

## Validación

- Pruebas sintéticas: selección y cohorte, ausencia de campos clínicos/contacto/nombres en evidencia del modelo, texto hostil sin propagación, JSON corrupto, ausencia de transcripción, motivos no registrados, discrepancias entre resultado e interpretación, comparación ganadas/perdidas, asociación temporal sin reutilización, límites de contexto y aislamiento CSO/CXO/CFO/CMO/CTO.
- API: fundador exacto, rol ajeno, usuario sin sesión, previews, periodos inválidos/futuros y no-store.
- Integración de cola en SQLite sintético: tres tareas por ampliación, idempotencia, periodo persistente, departamentos pausados, entrega al CEO y conservación de cierres originales; se mantiene la suite de presupuesto, concurrencia, recuperación y controles de evidencia.
- Sin migraciones, nuevas credenciales, automatizaciones externas, permisos operativos ni comunicaciones a clientes.

## Verificación real y ajuste de contexto

La prueba de noviembre del 11/12 localizó 22 decisiones de venta, 10 con análisis comercial, y 26 eventos de renovación sin análisis de llamada vinculable bajo el criterio conservador. La falta de vínculo no se interpreta como ausencia de llamadas ni se sustituye por motivos inventados.

El primer CSO produjo un porcentaje de cobertura calculado por el modelo: el control retiró esa sección y conservó el resto como informe parcial, manteniendo el original. Se incorpora ahora la cobertura calculada por el adaptador para futuros informes, sin relajar el control.

La primera síntesis del CEO se detuvo antes de llamar a xAI por tamaño de contexto (coste cero). Las ampliaciones comerciales limitan ahora su evidencia a comercial/retención y objetivos compatibles; el cierre general conserva sus demás áreas. Se compactan metadatos repetidos de hechos mediante `factDefaults` por herramienta: periodo y antigüedad se heredan solo cuando el hecho no los especifica. No se eliminan valores, calidad ni definiciones; la evidencia guardada sigue completa. Se mantiene el límite de 48.000 bytes y el presupuesto, con diagnóstico específico `context_too_large`.

La síntesis comercial excluye también informes generales previos como contexto comparativo; mantiene memoria y preferencias, pero una conclusión financiera afirmativa sin fuentes financieras se rechaza. Esto evita arrastrar comentarios de caja a la ampliación. El control conserva original y costes, y retira propuestas no aprobadas del informe rechazado. Fortalezas y oportunidades de mejora se distinguen expresamente; la cobertura desigual de análisis no se interpreta como causalidad.

La comprobación real detectó además una comparación que agrupaba seguimiento y disponibilidad como más frecuentes en pérdidas, aunque los patrones no respaldaban ambas direcciones. Se añade un control acotado de comparaciones explícitas frente a los recuentos por tema y grupo. Una contradicción conocida retira el apartado; puede conservarse el resto como síntesis parcial sin nuevas llamadas a la API. Los patrones omitidos no se consideran evidencia negativa. Este control no es una verificación semántica general ni convierte las recomendaciones de la IA en hechos o decisiones aprobadas.
