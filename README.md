# IMS — Inventory Management System

Office electronics tracking system. Built with Next.js 14, Express, Prisma, and SQLite.

## Features

- Device management with custom fields per category (add / edit / reorder fields)
- Brand management, with brand selection on devices
- Personnel tracking, bulk CSV import, and device assignments
- Assignment history (audit log)
- CSV export for devices and personnel
- QR codes linking to public device info pages (no PII exposed)
- Backup & restore (SQLite) with automatic pre-restore snapshots
- Self-service password change + admin password reset
- Mobile responsive, light/dark theme

## Security

- Input validation on every write endpoint (zod)
- Rate limiting on auth endpoints and the API surface
- Security headers; strict CORS (loopback/LAN origins only)
- The backend **refuses to start in production** with an empty, default, or weak
  `JWT_SECRET`. Generate one with `openssl rand -base64 48`.
- Set `COOKIE_SECURE=true` when serving over HTTPS.

## Project Structure

```
ims2/
├── backend/      # Express + Prisma API (port 4000)
└── frontend/     # Next.js admin panel + public QR device page /device/<id> (port 3001)
```

## Tech Stack

| Layer    | Technology                              |
|----------|-----------------------------------------|
| Backend  | Node.js, Express, TypeScript, Prisma, SQLite |
| Frontend | Next.js 14, TailwindCSS, TanStack Query |
| Auth     | JWT (httpOnly cookies)                  |

## Quick Start

Requires **Node.js 18+**.

```bash
npm run setup   # Install deps, configure env, run migrations
npm run dev     # Start backend and frontend
```

Open http://localhost:3001 and create your admin account.

## Run with Docker (macOS, Linux, Windows)

Requires Docker Desktop (Apple Silicon and Intel Macs both work).

```bash
cp .env.docker .env
# put a strong secret into .env (macOS sed shown; on Linux drop the '')
sed -i '' "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
docker compose up -d --build
```

Open http://localhost:3001 and create your admin account. Data lives in the
`db_data` volume and survives `docker compose down` (only `down -v` deletes it).

- To scan QR codes with a phone, set `PUBLIC_APP_URL=http://<your LAN IP>:3001`
  in `.env`. On macOS: `ipconfig getifaddr en0`. QR images are regenerated
  when a device is opened, so they follow this setting.
- QR labels printed before the QR page moved into the main app point at port
  3002. Docker serves the same app on 3002 too, so those labels keep working.
- The API (port 4000) is only reachable from inside the compose network.
- Logs: `docker compose logs -f backend`

## Forgotten password

The reset code is **not** shown in the browser, since anyone could request it.
It is written to the backend log, which only the server operator can read:

```bash
docker compose logs backend | grep password-reset
```

Another admin can also set a new password from Settings → Users.
Changing or resetting a password signs that user out of all other sessions.

## Tests

```bash
cd backend && npm test
```

## Commands

```bash
npm run dev     # Start all 3 services in one terminal (Ctrl+C to stop)
npm start       # Same as npm run dev
npm run stop    # Kill any running services (ports 3001, 4000)
npm run setup   # First-time setup (install deps, env files, migrations)
```

## License

MIT
