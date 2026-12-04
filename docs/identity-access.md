# Acceso rápido de FisioFit

Implementación para el adaptador público y la agenda. No concede permisos de paciente, fisio ni equipo y no enlaza datos clínicos por coincidencia de teléfono o email. El acceso a los programas de pacientes continúa usando su sistema actual.

## Experiencia

- Google / Apple / código por correo. El proveedor acredita la identidad de la cuenta; no entrega el teléfono.
- El adaptador pide WhatsApp una vez al guardar el perfil. La agenda precarga nombre, correo y teléfono y permite corregirlos.
- El teléfono tiene validación de formato, pero no verificación por SMS: no se garantiza que pertenezca a la persona.
- El consentimiento comercial por WhatsApp es independiente y opcional. Se puede retirar desde el perfil; no condiciona acceso, compras ni citas.
- El login conserva UTM y referido. Los códigos de comunidad permanecen en sessionStorage, fuera de las URL de los proveedores.
- Perfiles anteriores: abrir el acceso privado existente y elegir vincular. Un email coincidente no fusiona perfiles. Para añadir un proveedor a una cuenta existente, entrar primero y usar Vincular.
- Apple puede entregar un correo privado. Registrar el remitente de Resend en Apple antes de activar ese proveedor.

## Configuración sin secretos en Git

Variables nuevas, exclusivas de identidad:

| Variable | Valor/configuración |
| --- | --- |
| IDENTITY_LOGIN_ENABLED | Interruptor de activación; `true` en producción desde el 4 de diciembre de 2026 |
| IDENTITY_ORIGIN | `https://app.fisiofitteam.com` |
| IDENTITY_GOOGLE_CLIENT_ID | Cliente OAuth web dedicado a acceso de usuarios |
| IDENTITY_GOOGLE_CLIENT_SECRET | Secreto del mismo cliente, solo servidor |
| IDENTITY_APPLE_CLIENT_ID | Services ID asociado al App ID `com.fisiofitteam.app` |
| IDENTITY_APPLE_TEAM_ID | Equipo Apple Developer de FisioFit |
| IDENTITY_APPLE_KEY_ID | Clave con capacidad Sign in with Apple |
| IDENTITY_APPLE_PRIVATE_KEY | Clave P8 privada; admite saltos de línea o `\n` |

Reutiliza `RESEND_API_KEY`, `EMAIL_FROM` y `ENCRYPTION_KEY` ya existentes en servidor. La última cifra los tokens de revocación de Apple y las entregas temporales a la app. No reutilizar ni modificar `GOOGLE_CLIENT_*` de Calendar/Meet/Drive ni las claves APNs/FCM.

Callbacks exactos:

- Google: `https://app.fisiofitteam.com/api/identity/callback/google`
- Apple: `https://app.fisiofitteam.com/api/identity/callback/apple` (form_post)

Google solicita solo `openid email profile`. Revisar público externo y configuración de marca del proyecto; no ampliar permisos de Calendar/Drive para este acceso. Apple: habilitar Sign In with Apple en el App ID, registrar el Services ID, dominio y callback, crear la clave dedicada y configurar el remitente de correo privado. No añadir claves a variables NEXT_PUBLIC.

## Despliegue

1. `npx prisma generate --schema prisma/schema.production.prisma`.
2. `npm run test:identity`, `node --import tsx scripts/test-public-wod-api.ts`, `node --import tsx scripts/test-public-wod-entry.ts`, `node --import tsx scripts/test-public-wod-access.ts`, `node scripts/test-agenda-validation.cjs`.
3. `build:prod` ejecuta la migración SQL aditiva e idempotente en Vercel producción antes del build. No hace db push. Para staging, aplicar `scripts/sql/identity.sql` expresamente a una base aislada.
4. Configurar proveedores y remitente. Mantener el flag apagado hasta probar acceso real de ida y vuelta, cancelación, primer acceso, segundo acceso y Apple Hide My Email.
5. Activar `IDENTITY_LOGIN_ENABLED=true` en un despliegue. Si ningún método está configurado, la función permanece apagada. Revertir el flag y redesplegar restaura el acceso anterior; los enlaces privados existentes se conservan.

Las previews deben usar origen, callbacks, credenciales y base propios; no probar OAuth de producción desde un origen de preview. No se publica automáticamente una versión nativa al cambiar la web.

## iOS / Android

`@capacitor/browser` abre el proveedor fuera de la WebView. El callback devuelve un código aleatorio efímero en fragmento y la app lo canjea con un secreto creado antes del inicio, conservado en su sessionStorage. Un tercero que intercepte el esquema no puede canjear el código ni vincular cuentas sin esa prueba. La identidad verificada se cifra hasta el canje y solo entonces se crea/vincula la cuenta.

Se han actualizado SwiftPM, Gradle y el esquema `com.fisiofitteam.app://identity/callback`. Ejecutar `npx cap sync`, compilar, firmar y probar una nueva versión en dispositivos reales antes de enviarla a las tiendas. Las versiones anteriores sin Browser mantienen el acceso por email y los enlaces existentes; ocultan Google/Apple. En iOS no se muestra Google si Apple no está configurado. No se ha hecho una publicación nativa desde esta implementación.

## Seguridad y mantenimiento

- Estado, nonce, vinculación al navegador, Google PKCE, firma/issuer/audience/azp/exp/iat del ID token.
- Sesiones opacas guardadas como hash, httpOnly, secure en producción, 90 días. OAuth y OTP: 10 minutos; entrega nativa: 1 minuto y un solo uso.
- OTP: 5 intentos máximos, atado al navegador y consumo atómico. Límites por IP y correo. Sin envío de prueba a contactos reales.
- Origen exacto para mutaciones, cuerpos limitados, redirecciones permitidas explícitamente, respuestas sin caché ni referer. Sin tokens ni datos de personas en logs de identidad.
- El cron de retención existente limpia sesiones/intentos/códigos caducados. La supresión del acceso revoca el token Apple y conserva reservas; el historial WOD se borra primero por su flujo existente.
- El flag desactivado no requiere consultar tablas de identidad. Las credenciales y permisos de equipo/pacientes son independientes.

## Estado de verificación del entorno (4 diciembre 2026)

Con autorización del titular se han guardado OAuth Config Editor, Service Account Viewer y Service Usage Viewer para `fisiofitteam@fisiofitteam.com` en `fisiofit-app`. Su propietario anterior figura como usuario borrado. El proyecto conserva su público interno y sus integraciones existentes.

El acceso público usa el proyecto separado `fisiofit-acceso`, dentro de `fisiofitteam.com`, para no cambiar Calendar/Drive/Meet. Google Auth está en producción, con público externo y solo `openid`, `userinfo.email` y `userinfo.profile`. El cliente web dedicado usa el callback de esta página. La política de datos de Google se aceptó con autorización expresa del titular. El cliente provisional creado en el proyecto interno no se usa en la app.

Apple: Sign In with Apple está habilitado en `com.fisiofitteam.app` como App ID principal. Services ID `com.fisiofitteam.app.signin`, equipo `637572H8CD`, clave dedicada `FBWLC2QPV3`; dominio `app.fisiofitteam.com` y callback registrados. El dominio remitente `fisiofitteam.com` está registrado en Private Email Relay con SPF validado. La clave P8 está guardada como secreto de producción en Vercel, junto a las credenciales dedicadas de Google. APNs y FCM no se han modificado.

La implementación está integrada en main y desplegada en producción con `IDENTITY_LOGIN_ENABLED=true`. La migración aditiva se aplicó correctamente y `/api/identity/providers` devuelve los tres métodos habilitados. El acceso real con Google completó dos recorridos de ida y vuelta; la sesión conserva nombre y correo y la agenda los precarga. No se guardaron teléfono ni consentimiento comercial y no se generaron citas durante esta prueba.

Apple abre correctamente la pantalla de acceso a FisioFit App. Queda pendiente que el titular se autentique para verificar el callback real y Hide My Email. La cancelación está cubierta por pruebas automatizadas; todavía no se ha verificado manualmente en producción. La entrega real del correo de acceso y del relay de Apple también queda pendiente.

La versión nativa 1.2 (5) se compiló desde `7c5a877fe24ac1313afa637158966c5f5fe9de30`, con `npx cap sync` y firma automática actualizada de iOS. Xcode completó el archive y la exportación para App Store Connect; el IPA conserva el bundle `com.fisiofitteam.app` y su esquema de retorno. Gradle completó `bundleRelease` y el AAB supera `jarsigner -verify`. Los binarios están preparados, pero no se han subido a TestFlight/Google Play ni se ha probado el retorno OAuth en un dispositivo real. La actualización nativa permanece en la PR #115 hasta completar esas comprobaciones.
