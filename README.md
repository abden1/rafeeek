# Rafeek (رفيق)

Full-stack roadside assistance platform for Egypt and the MENA region.
Connects customers with verified drivers and mechanics, with live tracking,
an AI mechanic assistant (Pro), SOS emergency dispatch, and a credits system.

## Structure

- `backend/` - NestJS API, Prisma, PostgreSQL, Redis, Socket.io, Stripe
- `mobile/` - Expo (React Native) app with expo-router
- `deploy/` - Docker Compose, Nginx, and the Hostinger VPS guide

## What works

- Email/username + password auth with JWT access and rotating refresh tokens
- Signup with role split (customer, driver, mechanic), stored in PostgreSQL
- Forgot password: OTP emailed (logged to console if SMTP is unset), verify, reset
- KYC: role-aware document upload to local disk (S3-ready), admin review flow
- Location detection, reverse geocoding, place search, nearby provider search
- Order a service: customer requests, nearby employees get it, accept or decline
- Live order tracking on a map with the provider streaming location over WebSocket
- SOS: dispatch to nearest tow, escalate radius, call ambulance, fall back to 123
- AI mechanic assistant (Pro plan, 10 USD/month) with the full SEC/OPS rule set
- Points ledger and rewards, profile, settings (theme, language, notifications)
- Stripe Pro subscription with checkout and signed webhook

## Backend - local dev

Requirements: Node 18+ and a PostgreSQL database. Redis is optional (in-memory fallback).

```
cd backend
cp .env.example .env
```

Set DATABASE_URL in `.env` to your Postgres, then:

```
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run start:dev
```

The API runs on http://localhost:4000 with routes under `/api`.

Demo accounts (password: Password123):
- admin@rafeek.app
- customer@rafeek.app (Pro plan, AI unlocked)
- driver@rafeek.app (online)
- mechanic@rafeek.app (online)

## Mobile - local dev

```
cd mobile
npm install
npx expo start
```

Open in Expo Go or an emulator. The app talks to the API at the URL in
`mobile/app.json` under `extra.apiUrl`. Defaults:
- Android emulator: http://10.0.2.2:4000/api
- iOS simulator or device: change to your machine LAN IP, e.g. http://192.168.1.20:4000/api

## Configuration

Everything external is wired through `backend/.env`:
- AI_API_KEY plus AI_BASE_URL and AI_MODEL (DeepSeek or any OpenAI-compatible API)
- STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRO_PRICE_ID for Pro billing
- SMTP_HOST, SMTP_USER, SMTP_PASS for real OTP email
- GOOGLE_MAPS_API_KEY (optional; OpenStreetMap is used otherwise)
- STORAGE_DRIVER=s3 plus S3_* for KYC document storage on S3

When a key is missing the app still runs with a safe fallback so you can test
every flow before adding credentials.

## Production

See `deploy/README.md` for the Hostinger VPS walkthrough (Docker Compose,
Nginx reverse proxy with WebSocket support, HTTPS via certbot, Stripe webhook).
## Google / Apple sign-in setup

The flow is fully implemented. To enable it, add credentials in two places.

Backend `backend/.env`:
- GOOGLE_CLIENT_IDS: comma-separated allowed audiences (your iOS, Android, and Web client IDs)
- APPLE_CLIENT_ID: your Apple Services ID or bundle identifier

Mobile `mobile/app.json` under expo.extra:
- googleWebClientId, googleIosClientId, googleAndroidClientId from Google Cloud Console (OAuth client IDs)
- appleClientId for Apple sign-in

The server verifies every Google and Apple ID token against the provider JWKS
(issuer and audience checked) before creating or linking the account, so tokens
cannot be forged by the client. Apple sign-in appears on iOS only.
