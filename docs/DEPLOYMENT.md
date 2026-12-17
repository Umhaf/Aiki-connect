# AikiConnect Deployment & Google Play Guide

## 1. PostgreSQL Migrations & Seed Data
- Schema definition: `src/db/schema.ts`
- Drizzle configuration: `src/db/drizzle.config.ts`
- Push schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts --force`
- Idempotent seed runner: `ensureSeeded()` in `src/db/seed.ts` populates the 9 main categories, 45 subcategories (including COREN/ARCON/ICAN license flags), 3 Naira subscription plans, admin roles, and Kano State launch providers.

## 2. Web & API Production Deployment
- Build frontend bundle: `npm run build`
- Start production Express + WebSocket + static server on port `3000`: `npm start`
- Configure HTTPS / SSL termination on your reverse proxy or Cloud Run service and point Paystack/Flutterwave webhooks to:
  - `https://<your-domain>/api/webhooks/paystack`
  - `https://<your-domain>/api/webhooks/flutterwave`

## 3. Android APK / AAB Build (`mobile_flutter/`)
1. Open `mobile_flutter/` with Flutter SDK 3.22+.
2. Add your `google-services.json` from Firebase Console into `mobile_flutter/android/app/` for Firebase Cloud Messaging push notifications.
3. Configure signing keystore in `mobile_flutter/android/key.properties`.
4. Build release App Bundle for Google Play Console:
   ```bash
   flutter build appbundle --release --dart-define=API_BASE_URL=https://<your-domain>
   ```
5. Output AAB path: `mobile_flutter/build/app/outputs/bundle/release/app-release.aab`.
