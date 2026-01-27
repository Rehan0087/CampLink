#!/bin/sh
set -eu

cd /app/server

echo "Bootstrapping database if needed..."
node database/scripts/bootstrap.js

if [ "${INIT_DB:-}" = "true" ]; then
  echo "INIT_DB=true; seeding database via database/scripts/init.js"
  node database/scripts/init.js
fi

if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  echo "Running database migrations via database/scripts/migrate.js"
  node database/scripts/migrate.js
fi

exec node src/index.js
