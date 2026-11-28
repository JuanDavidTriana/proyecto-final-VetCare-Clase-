# Pruebas Funcionales, Integración API y E2E (`pruebas-hu/`)

Suite automatizada en **Python** con **Pytest**, **HTTPX** (API REST + permisos RBAC) y **Playwright** (E2E en navegador real) para validar las Historias de Usuario de VetCare contra el despliegue en `https://hiddecode.com`.

## Cobertura de Historias de Usuario

| Archivo | Historia / Módulo | Alcance |
|---|---|---|
| `test_hu01_autenticacion.py` | Autenticación y sesión (Better Auth) | Login válido/inválido, `401` sin sesión, `sign-out`, registro público forzado a `client` (RN-04), flujo UI `/login` y `returnUrl`. |
| `test_hu02_tutores.py` | Tutores (`/api/clients`) | Creación con `temporaryPassword`, búsqueda, edición, validaciones Zod (teléfono 10 dígitos, documento), `403` para rol `client`, flujo UI `/portal/tutores`. |
| `test_hu03_mascotas.py` | Mascotas (`/api/pets`) | Registro vinculado a tutor, ficha y edición conservando `tutor`, aislamiento `client` (RN-01, `404` ajeno), eliminación solo `owner` (D-03), flujo UI `/portal/mascotas`. |
| `test_hu04_citas.py` | Agenda y citas (`/api/appointments`) | Creación futura, choque de horario `409` (< 30 min, RN-09), cambio de estado `done`/`cancelled` por rol (RN-10, D-09), validaciones, flujo UI `/portal/agenda`. |
| `test_hu05_historial_clinico.py` | Historia clínica (`/api/pets/:id/records`) | Verifica la sección actual en `/portal/mascotas/:id` y deja preparados (con `skip`) los casos de HU-16/HU-17 pendientes del Sprint 3. |

## Requisitos e instalación

```bash
cd pruebas-hu
python -m venv .venv
```

En **Windows (PowerShell)**:
```powershell
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
```

En **Linux / macOS**:
```bash
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
```

## Variables configurables

Por defecto apunta a `https://hiddecode.com` y usa las credenciales de `seed:demo` (`app/api/src/seed/demo-data.js`). Puedes sobrescribirlas con variables de entorno o un archivo `.env` en `pruebas-hu/`:

```env
BASE_URL=https://hiddecode.com
OWNER_EMAIL=owner@vetcare.dev
OWNER_PASSWORD=Admin1234
VET_EMAIL=laura@vetcare.dev
ASSISTANT_EMAIL=camila@vetcare.dev
STAFF_PASSWORD=Demo1234
CLIENT_EMAIL=maria@correo.dev
CLIENT_PASSWORD=Cliente1234
```

## Comandos de ejecución

```bash
# Ejecutar toda la suite (API + E2E)
pytest

# Solo pruebas de integración API (HTTPX)
pytest -m api

# Solo pruebas End-to-End en navegador (Playwright)
pytest -m e2e --browser chromium

# E2E viendo el navegador en vivo
pytest -m e2e --headed --slowmo 250

# Ejecutar una Historia de Usuario específica
pytest -m hu04
```

> **Nota sobre Rate Limit:** `POST /api/auth/sign-in/email` tiene un límite de 20 peticiones cada 10 minutos por IP (`app/api/src/middlewares/rateLimit.js`). Las fixtures `owner_api`, `vet_api`, `assistant_api` y `client_api` reutilizan la sesión durante toda la ejecución para evitar bloqueos `429`.
