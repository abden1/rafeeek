# Rafeek - How to Run

Full stack: NestJS API + PostgreSQL + Expo (React Native, SDK 54) mobile app.
On Windows, run the PowerShell commands below.

---

## TL;DR (Windows, one command)

After the one-time setup (below), start everything with:

```
cd C:\Users\abdal\Documents\rafeeek
powershell -ExecutionPolicy Bypass -File .\start-rafeek.ps1
```

This opens 3 windows: Database, API, and the Expo dev server (with a QR code).
Scan the QR with Expo Go. Stop everything with `.\stop-rafeek.ps1`.

---

## Prerequisites

- Node.js 18 or newer (check: `node --version`)
- The Expo Go app on your phone (App Store / Google Play)
- Your phone on the SAME Wi-Fi as this computer

---

## One-time setup

### 1. Backend

```
cd C:\Users\abdal\Documents\rafeeek\backend
npm install
```

Make sure `backend\.env` exists (copy the template if not):

```
copy .env.example .env
```

For LOCAL dev the project ships with an embedded PostgreSQL (no install needed).
Start it in its own terminal and LEAVE IT RUNNING:

```
node scripts/start-db.mjs
```

Then, in another terminal, create the tables and demo data:

```
cd C:\Users\abdal\Documents\rafeeek\backend
npx prisma db push
npx prisma db seed
npm run build
```

### 2. Mobile

```
cd C:\Users\abdal\Documents\rafeeek\mobile
npm install
```

---

## Run it (every time)

Open 3 terminals (or just use start-rafeek.ps1):

Terminal 1 - Database (PostgreSQL on port 5433):
```
cd C:\Users\abdal\Documents\rafeeek\backend
node scripts/start-db.mjs
```

Terminal 2 - API (http://localhost:4000/api):
```
cd C:\Users\abdal\Documents\rafeeek\backend
node dist/main
```
(or for hot reload during development: `npm run start:dev`)

Terminal 3 - Expo dev server (for Expo Go):
```
cd C:\Users\abdal\Documents\rafeeek\mobile
$env:REACT_NATIVE_PACKAGER_HOSTNAME = "192.168.1.3"
npx expo start --lan
```

---

## Open the app on your phone (Expo Go)

- Scan the QR shown in the Expo terminal (or the file `rafeek-qr.png`).
- Or open this URL in Expo Go: `exp://192.168.1.3:8081`
- Android: use Expo Go - Scan QR code. iOS: use the Camera app.
- First load downloads the bundle over Wi-Fi (about 10 to 30 seconds), then it is fast.

NOTE: `192.168.1.3` is this computer's Wi-Fi IP. If your IP changes, run `ipconfig`,
find your IPv4 address, and update it in `mobile\app.json` (extra.apiUrl and
extra.socketUrl) and in the `REACT_NATIVE_PACKAGER_HOSTNAME` line above.

---

## Run in a browser (optional)

```
cd C:\Users\abdal\Documents\rafeeek\mobile
npx expo start --web --port 8888
```
Then open http://localhost:8888 (set extra.apiUrl in app.json to http://localhost:4000/api for browser use).

---

## Demo accounts (password: Password123)

- customer@rafeek.app  - customer, Pro plan (AI chat unlocked)
- driver@rafeek.app    - tow driver (online)
- mechanic@rafeek.app  - mechanic (online)
- admin@rafeek.app     - admin (KYC review)

---

## API keys and config (backend\.env)

Everything works with safe fallbacks; add real keys to enable each service:

- AI_API_KEY        - OpenRouter key (DeepSeek V4 Pro main + Nemotron Omni media; free fallback if no credits)
- STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRO_PRICE_ID - Pro subscription
- SMTP_HOST, SMTP_USER, SMTP_PASS - real OTP email (otherwise OTP is printed in the API terminal)
- GOOGLE_CLIENT_IDS, APPLE_CLIENT_ID - Google / Apple sign-in
- GOOGLE_MAPS_API_KEY - optional (OpenStreetMap used otherwise)

---

## Stop everything

```
cd C:\Users\abdal\Documents\rafeeek
powershell -ExecutionPolicy Bypass -File .\stop-rafeek.ps1
```
(frees ports 5433, 4000, 8081, 8888)

---

## Troubleshooting

- Phone shows "failed to fetch" or cannot connect:
  Open the firewall ports once, as Administrator:
  ```
  cd C:\Users\abdal\Documents\rafeeek
  powershell -ExecutionPolicy Bypass -File .\allow-firewall.ps1
  ```
  Also confirm the phone and PC are on the same Wi-Fi network.

- Login fails right after starting: the API may have started before the DB.
  Start the DB first, wait a few seconds, then start the API.

- Map shows a placeholder in Expo Go: react-native-maps needs a development build
  for full native maps; the app still works everywhere else.

- Maps / location need permission: allow location when the phone or browser asks.

---

## Production (Hostinger VPS + Supabase)

See `deploy/README.md` for the full guide. Summary:

1. Create a Supabase project; copy the pooled and direct connection strings.
2. On the VPS, set in `backend\.env`:
   - DATABASE_URL (Supabase pooled, port 6543, add ?pgbouncer=true&connection_limit=1)
   - DIRECT_URL  (Supabase direct, port 5432)
   - plus your real AI / Stripe / SMTP keys and APP_URL / CORS_ORIGINS
3. Deploy:
   ```
   cd deploy
   docker compose up -d --build
   ```
   The API container runs `prisma migrate deploy` on boot, so tables are created automatically.
4. Put Nginx in front (reverse proxy + HTTPS) using `deploy/nginx.conf` and certbot.
5. Build the mobile app with EAS (`npx eas build`) pointing extra.apiUrl at https://your-domain.