# Codemap

## Frontend (`client/`)

- App routing: `client/src/App.jsx`
- Pages: `client/src/pages/`
- Components: `client/src/components/`
- API config: `client/src/api/config.js`

## Backend (`server/`)

- Entry: `server/src/index.js`
- App wiring: `server/src/app.js`
- Routes: `server/src/routes/` (organized by feature)
- Middleware: `server/src/middleware/`
- DB + helpers: `server/src/db.js`, `server/src/shared.js`, `server/src/services/`
- DB query labels (searchable): `docs/DB_QUERIES.md`, `server/src/sql.js` (`dbAllL`/`dbGetL`/`dbRunL`)
- Background jobs: `server/src/jobs/`
- Debug scripts: `server/scripts/`
- DB schema + scripts: `server/database/` (`server/database/scripts/`, `server/database/schema.sql`)
- DB files (ignored): `server/database/data/`
