# Serie animada de Trial Reels

La app selecciona los gestos en `lib/trial-series.ts`. Un guion da lugar a dos aperturas. Cada movimiento tiene tres escenas vinculadas al desarrollo, una apertura y un cierre. El montaje se ejecuta en el Mac de edición. La app ofrece el lote para revisión y comprueba la aprobación de dirección por separado.

## Instalación y comprobación

Conservar la identidad del equipo ya registrada, sus dependencias y los recursos de marca en el Mac. Copiar el directorio `scripts/trial-mac/series`, el proceso `scripts/trial-mac/worker.ts` y los módulos `lib/trial-series.ts`, `lib/trial-examples.ts` y `lib/trial-reels.ts`. Conservar todos los recursos privados fuera de Git.

En la carpeta de trabajo, `media/serie` contiene las tipografías Pop, Chalk y Cond en TTF con sus licencias, la música original bed.m4a, la locución autorizada kip.ogg y sus tiempos en voice.json. Requiere Node 22 o superior, tsx, @napi-rs/canvas, ffmpeg y ffprobe. Ejecutar desde esa carpeta.

- `node --import tsx scripts/trial-mac/series/test.cjs` comprueba la animación, los tiempos, el cierre y los límites sin contactar con terceros.
- `node --import tsx scripts/trial-mac/series/preview.cjs` prepara el lote de referencia sin subirlo. Los archivos quedan en `runs/series`.
- El proceso habitual de montaje recibe encargos firmados. El mismo servicio de macOS se ejecuta al iniciar sesión y cada cinco minutos.
- La voz se conecta desde Piloto → Voz de Ales. Se requiere saldo de API con recarga automática desactivada. Limitar los permisos a account:read, voices:read y voices:write. La clave se cifra en el navegador para el Mac y se puede retirar desde el mismo panel.
- El motor utiliza la locución previa cuando coinciden las palabras. Para texto nuevo genera cada parte una sola vez. Reserva hasta 5.000 caracteres por lote semanal. Una solicitud sin confirmación bloquea la repetición con esa clave y semana. Comprueba el registro de HeyGen antes de autorizar un nuevo intento.
- Sin locución completa, el piloto enseña una versión visual pendiente, con música y el cierre disponible. Conectar la voz devuelve a montaje los borradores correspondientes. Las versiones aprobadas permanecen intactas.

El material de trabajo en `runs` incluye la caché de locuciones y los registros de reserva. No versionar, publicar ni eliminar las reservas al liberar espacio.
