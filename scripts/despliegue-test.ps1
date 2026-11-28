# Despliegue de PRUEBA de VetCare desde PowerShell (Windows con Docker Desktop).
#   .\scripts\despliegue-test.ps1            → despliega (o actualiza) y verifica
#   .\scripts\despliegue-test.ps1 -Reset     → borra los datos de prueba y despliega desde cero
#   .\scripts\despliegue-test.ps1 -Down      → apaga el despliegue de prueba
param([switch]$Reset, [switch]$Down)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$compose = @('compose', '-f', (Join-Path $root 'app\docker-compose.test.yml'))
$port = if ($env:TEST_WEB_PORT) { $env:TEST_WEB_PORT } else { '4300' }
$url = if ($env:TEST_PUBLIC_URL) { $env:TEST_PUBLIC_URL } else { "http://localhost:$port" }

if ($Down) { docker @compose down; exit $LASTEXITCODE }
if ($Reset) { Write-Host '▶ Borrando el despliegue de prueba y sus datos…'; docker @compose down -v }

Write-Host '▶ Construyendo y levantando el stack de prueba (mongo → seed → api → web)…'
docker @compose up -d --build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "▶ Esperando a que $url/health responda…"
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -Uri "$url/health" -UseBasicParsing -TimeoutSec 3 | Out-Null; $ok = $true; break } catch { Start-Sleep -Seconds 2 }
}
if (-not $ok) { Write-Host '✖ La API no respondió en 2 minutos. Revisa: docker compose -f app\docker-compose.test.yml logs api seed'; exit 1 }

Write-Host '▶ Resultado de la carga de datos:'
docker @compose logs seed --no-log-prefix | Select-Object -Last 15

Write-Host '▶ Pruebas de carga de datos y humo contra el despliegue:'
node (Join-Path $root 'scripts\verificar-despliegue.mjs') $url
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n✔ Despliegue de prueba listo en $url"
Write-Host '  Dueño: owner@vetcare.dev / Admin1234 · Veterinaria: laura@vetcare.dev / Demo1234'
Write-Host '  Auxiliar: camila@vetcare.dev / Demo1234 · Tutora: maria@correo.dev / Cliente1234'
