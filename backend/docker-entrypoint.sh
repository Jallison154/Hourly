#!/bin/sh
# Back up the database, apply migrations, then start the API.
set -e
DB=/data/prod.db
DIR=/data/backups
mkdir -p "$DIR"
if [ -s "$DB" ]; then
  last=$(ls -1t "$DIR"/hourly-*.db 2>/dev/null | head -1)
  # Skip when nothing changed, so repeated restarts don't push out older backups.
  if [ -z "$last" ] || ! cmp -s "$DB" "$last"; then
    cp "$DB" "$DIR/hourly-$(date +%Y%m%d_%H%M%S).db"
    ls -1t "$DIR"/hourly-*.db | tail -n +15 | xargs -r rm -f
  fi
fi
./node_modules/.bin/prisma migrate deploy
exec "$@"
