#!/usr/bin/env bash
# Despliegue de PRUEBA de VetCare: construye, levanta, carga datos de demostración y verifica.
#
#   ./scripts/despliegue-test.sh           → despliega (o actualiza) y verifica
#   ./scripts/despliegue-test.sh --reset   → borra los datos de prueba y despliega desde cero
#   ./scripts/despliegue-test.sh --down    → apaga el despliegue de prueba (conserva los datos)
#
# Requisitos: Docker con Compose y Node 22 (para la verificación). Ver app/README-DESPLIEGUE.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE=(docker compose -f "$ROOT/app/docker-compose.test.yml")
URL="${TEST_PUBLIC_URL:-http://localhost:${TEST_WEB_PORT:-4300}}"

case "${1:-}" in
  --down)
    "${COMPOSE[@]}" down
    exit 0
    ;;
  --reset)
    echo "▶ Borrando el despliegue de prueba y sus datos…"
    "${COMPOSE[@]}" down -v
    ;;
esac

echo "▶ Construyendo y levantando el stack de prueba (mongo → seed → api → web)…"
"${COMPOSE[@]}" up -d --build

echo "▶ Esperando a que $URL/health responda…"
for i in $(seq 1 60); do
  if curl -fsS "$URL/health" >/dev/null 2>&1; then
    break
  fi
  if [ "$i" -eq 60 ]; then
    echo "✖ La API no respondió en 2 minutos. Revisa: docker compose -f app/docker-compose.test.yml logs api seed"
    exit 1
  fi
  sleep 2
done

echo "▶ Resultado de la carga de datos:"
"${COMPOSE[@]}" logs seed --no-log-prefix | tail -n 15

echo "▶ Pruebas de carga de datos y humo contra el despliegue:"
node "$ROOT/scripts/verificar-despliegue.mjs" "$URL"

cat <<MSG

✔ Despliegue de prueba listo en $URL
  Dueño:        owner@vetcare.dev  / Admin1234
  Veterinaria:  laura@vetcare.dev  / Demo1234
  Auxiliar:     camila@vetcare.dev / Demo1234
  Tutora:       maria@correo.dev   / Cliente1234
MSG
