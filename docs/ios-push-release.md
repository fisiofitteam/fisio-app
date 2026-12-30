# iOS push release 1.1 (4)

The native app registers with APNs only after iOS grants permission. Patients and staff can disable this iPhone in their notification settings. Devices belong to a login session: logout/session deletion cascades to devices and receipts. Impersonation cannot register devices.

The existing PatientNotification and TeamNotification records are the source. The minute dispatcher respects recipients, unread state, expiry and notification preferences. Only notifications created after registration and within the previous 24 hours are eligible. Delivery has a database lease, retry backoff (transient errors only, five attempts), and a stable APNs collapse ID. A crash after Apple's acceptance but before saving a receipt can still cause redelivery; this is not an exactly-once protocol. Unregistered tokens are disabled. The daily reminder has a unique patient/date key.

Patient alerts keep their generic text and daily reminder. Staff see short templates
for known events, including the closer’s first name on the founder’s sale alert.
Never forward raw titles, bodies, patient names, amounts, chat text or action URLs.
Unknown events use the generic text. Staff taps use an opaque receipt reference
bound to the device session (up to seven days) and recheck visibility before redirecting. Taps resolve server-side against the currently signed-in account. Old native versions and web browsers keep the existing in-app bell.

## Server

- Production build applies scripts/sql/native-push.sql through db:migrate:push. This additive, idempotent migration does not rewrite existing notifications.
- Production secrets: APNS_TEAM_ID, APNS_KEY_ID, APNS_PRIVATE_KEY (PKCS8 .p8 contents), APNS_BUNDLE_ID=com.fisiofitteam.app. Keep private keys out of git and public build variables.
- APNS_USE_SANDBOX must be absent/false for TestFlight and App Store. Development builds require a sandbox-compatible key and an isolated test server.
- CRON_SECRET is required. /api/cron/push-dispatch fails closed when it is missing.
- If APNs configuration is absent, delivery is disabled and the activation prompt stays hidden.

## Native build

Enable Push Notifications on the existing Apple identifier and regenerate provisioning profiles. Use Xcode's existing distribution identity. Sync plugins with npm ci and npx cap sync ios before archiving. The release entitlement must be production in the exported App Store binary. Check the exported signature and provisioning profile before upload.

## Release verification

- npm run test:push covers ES256 authentication, recipients/preferences, safe links, account isolation, concurrent delivery claims, read/history exclusions, expired login, retries and invalidated tokens with synthetic data.
- Build the native Release target and inspect the signed export.
- TestFlight on a physical iPhone: allow notifications, receive a new test notification with app backgrounded/closed, tap it, disable notifications, log out, and switch between patient/staff test accounts. No production patient data should be used for testing.
- Confirm app privacy declarations still describe the device identifier used for app functionality. Submit the selected build and release notes only after the actual-device test.

Suggested release notes (Spanish):

Ahora puedes recibir los avisos de FisioFit directamente en tu iPhone, incluso con la app cerrada. Activa las notificaciones desde la app y gestiona tus preferencias en Ajustes. Toca un aviso para volver a FisioFit.
