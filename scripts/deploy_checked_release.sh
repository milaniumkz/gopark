#!/usr/bin/env bash
set -euo pipefail
: "${SHA:?Release SHA required}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]]
BASE=${GOPARK_DEPLOY_BASE:-/home/client}
CONFIG_DIR="$BASE/gopark"
RELEASE_DIR="$BASE/gopark-releases/$SHA"
ARCHIVE="/tmp/gopark-release-$SHA.tgz"
BACKUP_DIR="$BASE/backups/gopark-$SHA-$(date -u +%Y%m%dT%H%M%SZ)"
exec 9>/tmp/gopark-production-deploy.lock
flock -n 9 || { echo 'Another deploy is running'; exit 1; }
if [ -L "$BASE/gopark-current" ]; then
  PREVIOUS_DIR=$(readlink -f "$BASE/gopark-current")
else
  PREVIOUS_DIR="$CONFIG_DIR"
fi
# Confirm the existing services are healthy before touching anything.
curl --connect-timeout 5 --max-time 15 --retry 2 --retry-delay 2 -fsS http://127.0.0.1:3000/api/health > /tmp/gopark-predeploy-health.json
test -s "$ARCHIVE"
test -f "$CONFIG_DIR/.env"
test -d "$CONFIG_DIR/secrets"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
docker exec gopark-postgres pg_dump -U gopark gopark | gzip > "$BACKUP_DIR/database.sql.gz"
gzip -t "$BACKUP_DIR/database.sql.gz"
test -s "$BACKUP_DIR/database.sql.gz"
tar -czf "$BACKUP_DIR/configuration.tgz" -C "$CONFIG_DIR" .env secrets
tar -tzf "$BACKUP_DIR/configuration.tgz" > /dev/null
if [ -f "$BASE/gopark-current-sha" ]; then cp "$BASE/gopark-current-sha" "$BACKUP_DIR/previous-sha"; fi
printf '%s\n' "$PREVIOUS_DIR" > "$BACKUP_DIR/previous-directory"
# Keep the actual running image versions for rollback, without replacing their tags.
for service in api worker crm-web; do
  # Include recovered runtime files and pin rollback images before any build.
  docker commit --pause=false "gopark-$service" "gopark-rollback-$service:$SHA" > /dev/null
  docker image inspect "gopark-rollback-$service:$SHA" > /dev/null
  printf 'gopark-rollback-%s:%s\n' "$service" "$SHA" > "$BACKUP_DIR/$service-image"
done
API_PREVIOUS=$(cat "$BACKUP_DIR/api-image")
WORKER_PREVIOUS=$(cat "$BACKUP_DIR/worker-image")
CRM_PREVIOUS=$(cat "$BACKUP_DIR/crm-web-image")
printf 'services:\n  api:\n    image: %s\n  worker:\n    image: %s\n  crm-web:\n    image: %s\n' "$API_PREVIOUS" "$WORKER_PREVIOUS" "$CRM_PREVIOUS" > "$BACKUP_DIR/rollback.yml"
echo "Verified backup: $BACKUP_DIR"
# An existing checkout/release is never removed or overwritten.
if [ -e "$RELEASE_DIR" ]; then echo 'Release directory already exists; refusing overwrite'; exit 1; fi
mkdir -p "$RELEASE_DIR"
tar -xzf "$ARCHIVE" -C "$RELEASE_DIR"
for artifact in apps/driver-app/build/web apps/manager-app/build/web apk gopark-manager.apk gopark-driver.apk manager-download.html gopark-manager.zip gopark-driver.zip driver-download.html brigadir-vse-ekrany.pdf brigadir-screenshots.zip brigadir-screens.html brigadir-new-design; do
  if [ -e "$PREVIOUS_DIR/$artifact" ]; then
    mkdir -p "$RELEASE_DIR/$(dirname "$artifact")"
    cp -a "$PREVIOUS_DIR/$artifact" "$RELEASE_DIR/$artifact"
  elif [ -e "$CONFIG_DIR/$artifact" ]; then
    mkdir -p "$RELEASE_DIR/$(dirname "$artifact")"
    cp -a "$CONFIG_DIR/$artifact" "$RELEASE_DIR/$artifact"
  fi
done
printf 'services:\n  api:\n    image: gopark-api:%s\n  worker:\n    image: gopark-api:%s\n  api-migrate:\n    image: gopark-api:%s\n  crm-web:\n    image: gopark-crm-web:%s\n' "$SHA" "$SHA" "$SHA" "$SHA" > "$RELEASE_DIR/release-images.yml"
cd "$RELEASE_DIR"
compose=(docker compose -p gopark --env-file "$CONFIG_DIR/.env" -f docker-compose.server.yml -f release-images.yml)
if [ "${PREBUILT_IMAGES:-0}" = 1 ]; then
  docker image inspect "gopark-api:$SHA" "gopark-crm-web:$SHA" > /dev/null
  # Restore existing public downloads/web clients locally; no customer files leave
  # the server. This temporary container has no network or persistent volumes.
  assets_container="gopark-release-assets-$SHA"
  docker create --name "$assets_container" --network none --entrypoint sh "gopark-crm-web:$SHA" -c 'find /usr/share/nginx/html -type d -exec chmod 755 {} + && find /usr/share/nginx/html -type f -exec chmod 644 {} +' > /dev/null
  trap 'docker rm -f "$assets_container" > /dev/null 2>&1 || true' EXIT
  for pair in 'apps/driver-app/build/web:driver' 'apps/manager-app/build/web:manager' 'apk:apk'; do
    source_path=${pair%:*}
    target_path=${pair#*:}
    if [ -d "$RELEASE_DIR/$source_path" ]; then docker cp "$RELEASE_DIR/$source_path/." "$assets_container:/usr/share/nginx/html/$target_path/"; fi
  done
  for artifact in gopark-manager.apk gopark-driver.apk manager-download.html gopark-manager.zip gopark-driver.zip driver-download.html brigadir-vse-ekrany.pdf brigadir-screenshots.zip brigadir-screens.html brigadir-new-design; do
    if [ -e "$RELEASE_DIR/$artifact" ]; then docker cp "$RELEASE_DIR/$artifact" "$assets_container:/usr/share/nginx/html/"; fi
  done
  docker start --attach "$assets_container"
  [ "$(docker inspect --format '{{.State.ExitCode}}' "$assets_container")" = 0 ]
  # docker commit otherwise inherits the temporary chmod command/entrypoint.
  runtime_entrypoint=$(docker image inspect --format '{{json .Config.Entrypoint}}' "gopark-crm-web:$SHA")
  runtime_command=$(docker image inspect --format '{{json .Config.Cmd}}' "gopark-crm-web:$SHA")
  docker commit --change "ENTRYPOINT $runtime_entrypoint" --change "CMD $runtime_command" "$assets_container" "gopark-crm-web:$SHA" > /dev/null
  docker rm "$assets_container" > /dev/null
  trap - EXIT
else
  "${compose[@]}" build api crm-web
fi
# Build stages can exhaust a small server disk even when images finish building.
# Reclaim only unused build cache before starting the application or migrations.
available_kb=$(df -Pk "$BASE" | awk 'NR==2 {print $4}')
if [ "$available_kb" -lt 2097152 ]; then
  docker builder prune --all --force --keep-storage 512MB
fi
available_kb=$(df -Pk "$BASE" | awk 'NR==2 {print $4}')
if [ "$available_kb" -lt 524288 ]; then
  echo 'Insufficient free disk space after build; refusing application switch.' >&2
  exit 1
fi

# Resolve all runtime contracts before replacing healthy application containers.
"${compose[@]}" run --rm --no-deps --interactive=false -T api node --input-type=module -e 'await import("./apps/api/node_modules/@gopark/contracts/src/index.js"); await import("./apps/api/dist/apps/api/src/app.module.js"); console.log("Runtime module preflight OK")' < /dev/null
# Apply migrations only. Never re-seed an existing production database.
"${compose[@]}" run --rm --no-deps --interactive=false -T api-migrate node /app/node_modules/.pnpm/prisma@5.22.0/node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma < /dev/null
rollback() {
  result=$?
  trap - ERR
  echo 'Application update failed; restoring previous application images.'
  cd "$PREVIOUS_DIR"
  docker compose -p gopark --env-file "$CONFIG_DIR/.env" -f docker-compose.server.yml -f "$BACKUP_DIR/rollback.yml" up -d --no-deps --no-build --pull never --force-recreate api worker crm-web
  for attempt in $(seq 1 30); do
    if curl --max-time 5 -fsS http://127.0.0.1:3000/api/health; then break; fi
    sleep 2
  done
  exit "$result"
}
trap rollback ERR
"${compose[@]}" up -d --no-deps --no-build --pull never --force-recreate api worker crm-web
healthy=false
for attempt in $(seq 1 45); do
  if curl --max-time 5 -fsS http://127.0.0.1:3000/api/health > "$BACKUP_DIR/after-health.json"; then
    if docker exec -i gopark-api node -e 'const h=JSON.parse(require("fs").readFileSync(0,"utf8"));if(h.status!=="ok"||h.mode!=="prisma"||!h.redisQueueReady||!h.productionStartupSafe)process.exit(1)' < "$BACKUP_DIR/after-health.json"; then
      healthy=true
      break
    fi
  fi
  sleep 2
done
[ "$healthy" = true ]
[ "$(docker inspect --format '{{.Config.Image}}' gopark-api)" = "gopark-api:$SHA" ]
[ "$(docker inspect --format '{{.State.Running}}' gopark-worker)" = true ]
# Exercise the generated Prisma client and history column without exposing customer data.
docker exec gopark-api node -e 'const {PrismaClient}=require("./apps/api/node_modules/@prisma/client");const p=new PrismaClient();p.incident.findFirst({select:{statusHistory:true}}).then(()=>console.log("Incident history database read OK")).catch(()=>{console.error("Incident history database read failed");process.exitCode=1}).finally(()=>p.$disconnect())'
curl --connect-timeout 5 --max-time 15 -fsS http://127.0.0.1:3000/ > /dev/null
# Commit the active-release pointer only after all checks pass.
ln -sfn "$RELEASE_DIR" "$BASE/gopark-current"
printf '%s\n' "$SHA" > "$BASE/gopark-current-sha"
trap - ERR
cat "$BACKUP_DIR/after-health.json"
printf '\nDeployed checked release %s\n' "$SHA"
