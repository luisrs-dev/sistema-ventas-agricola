#!/usr/bin/env bash
set -euo pipefail
umask 077

root=/opt/sistema-ventas-agricola
export RELEASE="${1:?Missing release identifier}"
cd "$root/releases/$RELEASE"
exec 9>"$root/deploy.lock"
flock 9

# The release directory is private. Container users still need readable sources.
(umask 022; tar --no-same-permissions -xzf release.tar.gz)
rm release.tar.gz
compose() {
  docker compose --project-name sistema-ventas-agricola-prod --env-file "$root/.env" -f deploy/compose.yml "$@" </dev/null
}

compose build backend frontend
compose up -d --wait --wait-timeout 240 mysql

mkdir -p "$root/backups"
backup="$root/backups/$RELEASE.sql.gz"
compose exec -T mysql sh -ec '
  export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
  exec mysqldump --single-transaction --no-tablespaces -uroot "$MYSQL_DATABASE"
' | gzip > "$backup.partial"
mv "$backup.partial" "$backup"

compose run --rm --no-deps backend pnpm db:migrate
compose up -d --no-build --wait --wait-timeout 120
compose exec -T frontend wget -qO /dev/null http://127.0.0.1/
compose exec -T frontend wget -qO /dev/null http://127.0.0.1/api/v1/health/ready
ln -sfn "$PWD" "$root/current"
echo "Release $RELEASE is ready"
