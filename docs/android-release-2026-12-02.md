# Android release 1.1 (4) — 2026-12-02

## Verified
- Package: com.fisiofitteam.app. Google Play app ID: 4975649066870351303.
- Internal test 1.1 (4) installed on the user's Xiaomi 2107113SG.
- Android push received and explicitly confirmed by the owner. Opening the app by tapping that notification is not yet confirmed.
- FCM uses keyless Vercel OIDC / Google Workload Identity Federation. No downloaded service-account private key.
- Production review-account changes: PRs #104 and #105; production READY at fbb63201748d0ddfda600399c7139d5b4f0fec01.
- Synthetic patient login was exercised in production. Review patient is isTest=true, has a demo programme, sessions, forms and metrics; community and challenge results are isolated from real patients.
- Google Play App access now uses the dedicated review account. Credentials are in sensitive Vercel environment configuration and Google Play App access, never in this repository. Existing Apple review configuration is unchanged.

## Google Play submission
The closed track “FisioFit Team” was updated from the old version 1 (1.0) draft to version 4 (1.1). On 2026-12-02 Google Play confirmed “15 cambios enviados a revisión” and “Cambios en revisión”.
- Track ID: 4700729730861315266.
- Existing FisioFit Team tester email list retained.
- Closed track enabled for all 178 countries/regions and the rest of the world, independently of production.
- Listing, icon, feature graphic, four screenshots, Data Safety and no-advertising-ID declaration saved and submitted.
- No production release. The 12-tester / 14-day period has not been completed.
- Non-blocking bundle warnings: no ReTrace mapping and no native debug symbols.

## Account requirement discovered before purchasing testers
Current developer account is Personal. Existing Health declaration includes Physical Therapy and Rehabilitation.
Google requires organization accounts for medical/health services. Conversion requires a verified website and an organizational identity/payments profile with D-U-N-S; the account-type change button is currently disabled until website verification.
Peerbeta developer terms exclude categories reserved for organization accounts. No Peerbeta account, contract acceptance, payment or campaign has been created.
Owner has been asked whether their professional activity already has a D-U-N-S number. Do not represent a company that does not exist or misclassify physiotherapy as generic fitness.

References:
- https://support.google.com/googleplay/android-developer/answer/10788890
- https://support.google.com/googleplay/android-developer/answer/14738291
- https://support.google.com/googleplay/android-developer/answer/16260648
- https://peerbeta.com/legal/developer-terms
- https://www.informa.es/informacion-empresarial/nacional/yoautonomo

## Listing assets
- assets/google-play/icon-512.png: existing brand icon flattened to RGB PNG.
- assets/google-play/feature-2026.png: 1024x500 graphic; generator scripts/generate-play-feature-2026.mjs writes assets/play-feature-graphic-2026.png.
- Feature graphic declared AI-created/edited in the Play resource library; actual screenshots not labeled.
- Four actual 432x768 mobile viewport screenshots of the synthetic patient, saved in the owner's Google Drive and attached in Play:
  - Home: https://drive.google.com/file/d/1_ybUFfULk65wjSmlSklJOIBSyt7WFEIp/view
  - Week: https://drive.google.com/file/d/17T3ta9ybmdq8K9gSMDUV-7J4_k_UCnl3/view
  - Session: https://drive.google.com/file/d/1YnweJiF2q7kYnimYBIgUW_ugXcqPWsid/view
  - Timer: https://drive.google.com/file/d/12PsL_D3io1b_PXjy54XeccBo_1HdD1S0/view
Drive sharing was not changed. No real patient information appears in these images.

## Tester checklist once access is available
Use the dedicated synthetic account and only fictitious input. Do not perform physical exercise for testing or upload real health information.
1. Install from the Google Play closed opt-in link and sign in via Patient access.
2. Open home, week, assigned session and its instructions.
3. Enter a fictitious form/metric response; check navigation and persistence.
4. Open classes and timer; start, pause and reset a short timer.
5. Enable notifications voluntarily, background the app and confirm arrival plus navigation on tap.
6. Record device/Android version, reproducible bugs and feedback on days 1, 7 and 14.
7. Make necessary fixes from feedback. Only apply for production when Play confirms eligibility; report actual engagement honestly.

Closed opt-in URL (requires approval and tester eligibility):
https://play.google.com/apps/testing/com.fisiofitteam.app
