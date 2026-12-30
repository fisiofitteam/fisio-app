# Android push and release

Android package: `com.fisiofitteam.app`. Release 1.1 uses version code 4.
The native shell loads the production site and includes Capacitor Push Notifications.

## Server authentication

FCM uses Vercel OIDC → Google Security Token Service → service-account impersonation.
No permanent Google service-account key is needed. Keep the organization's key-creation restriction enabled.

Production environment variables:

- `FCM_PROJECT_ID`: Firebase project ID.
- `FCM_CLIENT_EMAIL`: service account with `roles/firebase.messagingAdmin` on that project.
- `FCM_WORKLOAD_IDENTITY_PROVIDER`: `projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER`.

The Vercel project uses the team OIDC issuer. Google trusts only the production
subject `owner:fisiofitcross-projects:project:fisio-app:environment:production`.
That exact principal has Workload Identity User on the push sender service account.
Preview and development have no FCM production configuration or trust grant.
Update both trust and service-account binding if the Vercel team/project is renamed.

The existing push migration adds a platform column defaulting to `ios`, preserving
registered iPhones. Android tokens retain their original case. Both transports use
the existing recipient, session, preference, retry, and duplicate-delivery checks.
Patient alerts keep their generic text and daily reminder. Staff see short templates
for known events, including the closer’s first name on the founder’s sale alert.
Never forward raw titles, bodies, patient names, amounts, chat text or action URLs.
Unknown events use the generic text. Staff taps use an opaque receipt reference
bound to the device session (up to seven days) and recheck visibility before redirecting.

## Native build

Provision the matching Firebase Android `google-services.json` into `android/app/`.
Provision the existing Play upload keystore and `android/key.properties` securely.
These files are excluded from Git. Use Java 21 and Android SDK 36.

```sh
npm ci
npx cap sync android
cd android
./gradlew bundleRelease assembleRelease
```

Upload `android/app/build/outputs/bundle/release/app-release.aab` to the internal
Google Play track first. Verify sign-in, explicit push consent, background delivery,
notification tap, disabling notifications, and logout on a physical Android device.
Android 12 and earlier still require the app's explicit opt-in even though the OS
reports notification permission as granted. Analytics collection is disabled.

## Publication dependencies

Google Play production access requires the account's closed testing requirement to
be met, including real engagement and feedback. Do not substitute extra email
accounts for real testers. External testers must use isolated synthetic data.
Peerbeta was selected for preparation; payment and external access are not included
in the code release.

Apple's December 2, 2026 upload email for iOS 1.1 build 4 reports successful delivery
and an SDK warning: submissions from April 2027 require Xcode 27/iOS 27 SDK or later.
That future requirement does not reject the December submission.
