# Rafeek Deployment (Hostinger VPS)

This guide deploys the Rafeek backend (API + PostgreSQL + Redis) to a Hostinger VPS.
The mobile app is built separately with Expo and points at this server.

## 1. Prepare the VPS

SSH into your VPS, then install Docker and Compose:

```
apt update && apt install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx
systemctl enable --now docker
```

## 2. Upload the project

Copy the repo to the server (git clone or scp). Then:

```
cd rafeek/backend
cp .env.example .env
nano .env
```

Fill in real values in `.env`:
- DATABASE_URL: postgresql://rafeek:YOUR_DB_PASS@postgres:5432/rafeek?schema=public
- REDIS_URL: redis://redis:6379
- JWT secrets: generate with `openssl rand -hex 48`
- SMTP_* for email OTP, AI_API_KEY for the AI assistant, STRIPE_* for Pro billing
- APP_URL: https://api.yourdomain.com
- CORS_ORIGINS: your app origins

## 3. Start the stack

```
cd ../deploy
POSTGRES_PASSWORD=YOUR_DB_PASS docker compose up -d --build
```

The API container runs `prisma migrate deploy` on boot, creating all tables.
Seed demo data (optional):

```
docker compose exec backend npx prisma db seed
```

## 4. Nginx + HTTPS

Point a domain (api.yourdomain.com) at the VPS IP. Then:

```
cp nginx.conf /etc/nginx/sites-available/rafeek
ln -s /etc/nginx/sites-available/rafeek /etc/nginx/sites-enabled/rafeek
nginx -t && systemctl reload nginx
certbot --nginx -d api.yourdomain.com
```

Now the API is live at https://api.yourdomain.com with WebSocket support.

## 5. Point the mobile app at the server

In `mobile/app.json` set:
- extra.apiUrl: https://api.yourdomain.com/api
- extra.socketUrl: https://api.yourdomain.com

Then build with EAS or run `npx expo start`.

## 6. Stripe webhook

In the Stripe dashboard add a webhook to:
https://api.yourdomain.com/api/payments/webhook
Copy the signing secret into STRIPE_WEBHOOK_SECRET and restart the backend.
## Using Supabase as the database (recommended for Hostinger)

Supabase gives you a managed PostgreSQL. In the Supabase dashboard: Project Settings -> Database -> Connection string.

Set these in backend/.env on the VPS:
- DATABASE_URL: the "Connection pooling" string (host ...pooler.supabase.com, port 6543). Append `?pgbouncer=true&connection_limit=1`.
- DIRECT_URL: the "Direct connection" string (port 5432). Used by Prisma for migrations.

Example:
  DATABASE_URL="postgresql://postgres.PROJECT:PASS@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
  DIRECT_URL="postgresql://postgres.PROJECT:PASS@aws-0-REGION.pooler.supabase.com:5432/postgres"

Then create the schema and seed:
  npx prisma migrate deploy   (or: npx prisma db push)
  npx prisma db seed

The Docker image already runs `prisma migrate deploy` on boot, so with DATABASE_URL + DIRECT_URL set, tables are created automatically on first start.
