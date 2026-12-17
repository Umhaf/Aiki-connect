# AikiConnect – Professional Services Marketplace

**Tagline:** Find Professionals. Get Work. Grow Together.

AikiConnect is a Nigerian digital platform connecting customers in Kano State (starting across Kano Municipal, Nassarawa, Tarauni, Fagge, Gwale, Dala, Kumbotso, and Ungogo) and all 36 states + FCT with skilled workers, artisans, freelancers, technicians, and certified professionals.

## Architecture & Stack

- **Web Frontend:** React 19, TypeScript, Tailwind CSS v4 (Bilingual English / Hausa, NGN / ₦ formatting).
- **Backend API & Real-Time:** Express (`server.ts`), WebSockets (`ws` on `/ws`), Drizzle ORM.
- **Databases:**
  - **PostgreSQL (Cloud SQL):** 30 normalized tables (`src/db/schema.ts`) powering the marketplace directory, jobs, quotations, bookings, real-time messaging, payments, and admin analytics.
  - **Cloud Firestore:** Owner-isolated user profiles, private contact info, saved professionals, and synced job drafts (`firebase-blueprint.json` & `firestore.rules`).
- **Authentication:** Firebase Auth (Google Sign-In via ID token verification) + Email/Phone Password (`scrypt`) + 6-digit OTP verification + Admin RBAC.
- **Payments:** Paystack & Flutterwave server-side initialization, transaction verification, signed webhook validation, and duplicate-safe Commission accounting.
- **Mobile Source:** Flutter scaffold in `mobile_flutter/`.

## Environment Credentials Required

Configure secrets via environment variables (see `.env.example`):
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (Provisioned automatically by Cloud SQL in AI Studio)
- `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` (for live Paystack NGN checkout & webhooks)
- `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH` (for live Flutterwave NGN checkout & webhooks)
- `ADMIN_PASSCODE` (optional override; otherwise claimable on first run via `/api/auth/admin-claim`)
