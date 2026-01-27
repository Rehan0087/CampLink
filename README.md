# CampLink

Campus activity + group finding app.

## Repo layout

- `client/` React + Vite frontend
- `server/` Express + SQLite backend
- `docs/` project docs (plans, codemap)

## Run (Windows)

- `run.bat` starts both client and server in dev mode.

## SMS reminders (optional)

- Configure SMS in `server/.env` (see `server/.env.example`). The server can send SMS for activity reminders and when an activity starts.
- Dev: set `SMS_DRY_RUN=true` to log outgoing messages instead of sending.

## Host from this PC (Windows)

- Dev mode on LAN: run `run-lan.bat`, then open `http://<THIS-PC-IP>:5173` from other devices.
- Hosted mode (recommended): run `host.bat`, then open `http://<THIS-PC-IP>:3000` from other devices.
- Make sure Windows Firewall allows inbound TCP on `3000` (and `5173` if using LAN dev mode).

## Docker (recommended for hosting)

- Build + run: `docker compose up --build`
- Open: `http://localhost:3000`
- Database is persisted in a named volume (`camplink-db`) mounted at `server/database/data/`.
- Optional demo seed: `INIT_DB=true docker compose up --build` (seeds users + sample data).

## Demo data

- Reset + seed (dev): `cd server && npm run init-db`
- Auto-seed (dev): `cd server && npm run dev` will seed when the DB is empty.
- Demo logins (password: `password123`):
  - Admin: `admin@uni.edu`
  - Student: `john@uni.edu`
  - Student: `jane@uni.edu`

## Find code quickly

- High-level map: `docs/CODEMAP.md`
- Backend query labels: `docs/DB_QUERIES.md` (all SQL is prefixed with searchable labels)
- Frontend routes/pages: `client/src/App.jsx`, `client/src/pages/`
- Backend routes: `server/src/routes/`
