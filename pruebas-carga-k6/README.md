# Pruebas de Rendimiento, Carga, Estrés y Picos (`pruebas-carga-k6/`)

Scripts en **k6** diseñados para evaluar el rendimiento de VetCare apuntando por defecto a `http://161.35.115.241:4200` (configurable mediante `BASE_URL` para evitar bloqueos de WAF/Cloudflare durante pruebas sintéticas).

## Escenarios incluidos

| Archivo | Tipo de prueba | Perfil de VUs | Umbrales (`thresholds`) |
|---|---|---|---|
| `load-test.js` | Carga normal | Rampa gradual hasta 50 VUs (2 min) | `p(95) < 500ms`, fallos `< 1%` |
| `stress-test.js` | Estrés | Escalonado `20 → 50 → 100 → 150 → 200` VUs | `p(95) < 1200ms`, fallos `< 5%` |
| `spike-test.js` | Picos | Salto súbito `10 → 120` VUs en `10s` y retorno a `10` | `p(95) < 1000ms`, fallos `< 2%` |

> **Manejo de sesión y Rate Limit:** Todos los scripts autentican **una única vez** en `setup()` mediante `POST /api/auth/sign-in/email` (`owner@vetcare.dev` / `Admin1234` por defecto) y reutilizan la cookie de sesión en los VUs. Esto evita disparar el límite de 20 logins cada 10 minutos por IP (`app/api/src/middlewares/rateLimit.js`).

## Instalación de k6

- **Windows (Winget / Chocolatey):**
  ```powershell
  winget install Grafana.k6
  # o con Chocolatey:
  choco install k6
  ```
- **macOS (Homebrew):**
  ```bash
  brew install k6
  ```
- **Linux (Debian / Ubuntu):**
  ```bash
  sudo gpg -k
  sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
  echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
  sudo apt-get update && sudo apt-get install k6
  ```

## Comandos de ejecución

Ejecuta desde la carpeta `pruebas-carga-k6/`:

```bash
cd pruebas-carga-k6

# 1. Prueba de Carga normal
k6 run load-test.js

# 2. Prueba de Estrés
k6 run stress-test.js

# 3. Prueba de Picos
k6 run spike-test.js
```

### Sobrescribir URL o credenciales

```bash
# Apuntar a otro entorno (ej. local o dominio)
k6 run -e BASE_URL=http://localhost:4200 load-test.js

# Usar otras credenciales de staff/owner
k6 run -e LOGIN_EMAIL=laura@vetcare.dev -e LOGIN_PASSWORD=Demo1234 load-test.js
```

## Reportes generados

Al finalizar cada ejecución, `handleSummary()` genera automáticamente en `pruebas-carga-k6/`:
- `summary-load.html` / `summary-load.json`
- `summary-stress.html` / `summary-stress.json`
- `summary-spike.html` / `summary-spike.json`
