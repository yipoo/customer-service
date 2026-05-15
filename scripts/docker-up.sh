#!/usr/bin/env bash
# Smart docker:up — detect local Postgres / Redis / MinIO / Mailhog and reuse if
# present (with right credentials). Only spin up missing pieces via Docker.
# Updates .env's DATABASE_URL / REDIS_URL / S3_ENDPOINT to point at whichever
# instance ends up being used.

set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# -------- helpers --------
has_cmd() { command -v "$1" >/dev/null 2>&1; }

# `lsof -ti tcp:PORT -sTCP:LISTEN` — true if a server is bound to the port
port_listening() {
  [ -n "$(lsof -ti tcp:"$1" -sTCP:LISTEN 2>/dev/null)" ]
}

# Update or insert a KEY=VALUE line in .env (in-place, preserves other lines)
set_env() {
  local key="$1" value="$2"
  local file="$ROOT/.env"
  if grep -q "^${key}=" "$file" 2>/dev/null; then
    # Use a sentinel to avoid sed delimiter conflicts with values containing /
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k{print k"="v;next} {print}' "$file" > "$file.tmp" && mv "$file.tmp" "$file"
  else
    echo "${key}=${value}" >> "$file"
  fi
}

# Test if Redis on host:port responds to PING. Uses redis-cli if present,
# otherwise falls back to a one-shot docker run.
redis_ping() {
  local host="$1" port="$2"
  if has_cmd redis-cli; then
    [ "$(redis-cli -h "$host" -p "$port" ping 2>/dev/null)" = "PONG" ]
  else
    [ "$(docker run --rm --network host redis:7-alpine redis-cli -h "$host" -p "$port" ping 2>/dev/null | tail -1)" = "PONG" ]
  fi
}

echo "🔍 Detecting local services..."

# -------- Postgres --------
PG_REUSE=0
PG_PORT=5434  # default docker mapping
PG_URL=""

if has_cmd pg_isready && pg_isready -h localhost -p 5432 -q 2>/dev/null; then
  echo "  ✓ Postgres listening on localhost:5432"
  # Try to connect as cs/cs
  if PGPASSWORD=cs psql -h localhost -p 5432 -U cs -d customer_service -c "SELECT 1" >/dev/null 2>&1; then
    echo "    → cs/customer_service accessible, reusing"
    PG_REUSE=1; PG_PORT=5432
    PG_URL="postgresql://cs:cs@localhost:5432/customer_service?schema=public"
    # Verify pgvector extension available (might need re-install)
    HAS_VECTOR=$(PGPASSWORD=cs psql -h localhost -p 5432 -U cs -d customer_service -tAc "SELECT 1 FROM pg_available_extensions WHERE name='vector'" 2>/dev/null)
    if [ "$HAS_VECTOR" != "1" ]; then
      echo "    ⚠ pgvector extension NOT available in local Postgres."
      echo "      Install via: 'brew install pgvector' (macOS) then restart postgres@15"
      echo "      Falling back to Docker (with pgvector built-in)."
      PG_REUSE=0; PG_URL=""; PG_PORT=5434
    fi
  else
    # Try bootstrap with a few common superuser identities
    for su in postgres "$USER"; do
      if psql -h localhost -p 5432 -U "$su" -d postgres -c "SELECT 1" >/dev/null 2>&1; then
        echo "    → no cs user, bootstrapping as $su..."
        psql -h localhost -p 5432 -U "$su" -d postgres <<SQL >/dev/null 2>&1 || true
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='cs') THEN
    CREATE ROLE cs LOGIN PASSWORD 'cs' CREATEDB SUPERUSER;
  END IF;
END \$\$;
SQL
        psql -h localhost -p 5432 -U "$su" -d postgres -c "CREATE DATABASE customer_service OWNER cs" 2>/dev/null || true
        # Ensure extensions exist
        PGPASSWORD=cs psql -h localhost -p 5432 -U cs -d customer_service <<SQL >/dev/null 2>&1
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;
SQL
        # Verify pgvector got installed (the most likely blocker)
        if PGPASSWORD=cs psql -h localhost -p 5432 -U cs -d customer_service -tAc "SELECT 1 FROM pg_extension WHERE extname='vector'" 2>/dev/null | grep -q 1; then
          echo "    ✓ bootstrap OK, reusing local Postgres"
          PG_REUSE=1; PG_PORT=5432
          PG_URL="postgresql://cs:cs@localhost:5432/customer_service?schema=public"
        else
          echo "    ⚠ pgvector unavailable on local Postgres → falling back to Docker"
        fi
        break
      fi
    done
    if [ "$PG_REUSE" = "0" ]; then
      echo "    → cannot connect with cs/cs nor any known superuser, will use Docker"
    fi
  fi
else
  echo "  · no local Postgres on 5432, will use Docker"
fi

# -------- Redis --------
REDIS_REUSE=0
REDIS_PORT=6380
REDIS_URL=""

if port_listening 6379 && redis_ping localhost 6379; then
  echo "  ✓ Redis listening on localhost:6379, reusing"
  REDIS_REUSE=1; REDIS_PORT=6379
  REDIS_URL="redis://localhost:6379"
else
  echo "  · no local Redis on 6379, will use Docker"
fi

# -------- MinIO --------
MINIO_REUSE=0
if port_listening 9000; then
  # Best-effort detect: any listener on 9000 = assume MinIO/S3
  echo "  ✓ S3-compatible service on localhost:9000, reusing"
  MINIO_REUSE=1
else
  echo "  · no local S3 on 9000, will use Docker (MinIO)"
fi

echo ""
echo "📝 Writing .env overrides..."
[ -n "$PG_URL" ] && { set_env DATABASE_URL "$PG_URL"; echo "  DATABASE_URL → $PG_URL"; } || {
  set_env DATABASE_URL "postgresql://cs:cs@localhost:$PG_PORT/customer_service?schema=public"
  echo "  DATABASE_URL → docker (5432→$PG_PORT)"
}
[ -n "$REDIS_URL" ] && { set_env REDIS_URL "$REDIS_URL"; echo "  REDIS_URL    → $REDIS_URL"; } || {
  set_env REDIS_URL "redis://localhost:$REDIS_PORT"
  echo "  REDIS_URL    → docker (6379→$REDIS_PORT)"
}
# also sync the docker-compose port for postgres/redis via env (compose reads from env file or shell)

# -------- Build the docker compose service list --------
SERVICES=""
[ "$PG_REUSE"    = "0" ] && SERVICES="$SERVICES postgres"
[ "$REDIS_REUSE" = "0" ] && SERVICES="$SERVICES redis"
[ "$MINIO_REUSE" = "0" ] && SERVICES="$SERVICES minio"
# Mailhog: no realistic local alternative, always start
SERVICES="$SERVICES mailhog"

# Trim leading space
SERVICES=$(echo "$SERVICES" | xargs)

if [ -z "$SERVICES" ]; then
  echo ""
  echo "✓ All services already running locally. Nothing to start."
  exit 0
fi

echo ""
echo "🐳 Starting docker compose for: $SERVICES"
docker compose up -d $SERVICES

echo ""
echo "✓ Ready. Use 'pnpm db:push && pnpm db:seed' to initialize the schema if first run."
