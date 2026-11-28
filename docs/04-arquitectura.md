# 04 · Arquitectura

## Vista general

VetCare es una aplicación **MEAN** organizada como **monorepo**: la documentación vive en `docs/` y el código del backend en `app/api/`. Frontend y backend se construyen y despliegan por separado.

```mermaid
flowchart LR
    U["Usuario<br/>(navegador)"] -->|HTTPS| W["app/web/<br/>Angular SPA"]
    W -->|"REST + JSON<br/>cookie de sesión httpOnly"| A["app/api/<br/>Node.js + Express"]
    A -->|Mongoose| M[("MongoDB")]
    A -->|"Better Auth<br/>sesiones y cuentas"| M
    GH["GitHub Actions<br/>CI/CD"] -.->|build + deploy| W
    GH -.->|build + deploy| A
```

## Stack

| Capa | Tecnología | Por qué |
|---|---|---|
| Frontend | Angular 22 (standalone, signals) + Spartan UI (`@spartan-ng/brain` y directivas `hlm*`) + Tailwind CSS 4 | Framework del programa; componentes propios con las reglas de [`AGENTS.md`](../app/web/AGENTS.md) |
| Backend | Node.js 22 + Express 5 | API REST con manejo de errores async |
| Base de datos | MongoDB 7 + Mongoose | Ver [ADR-0001](./adr/0001-mongodb.md) |
| Autenticación | Better Auth + sesiones en cookies httpOnly + Argon2id (verifica bcrypt heredado) | Ver [ADR-0002](./adr/0002-better-auth.md) y [ADR-0004](./adr/0004-argon2id.md) |
| Validación | Zod | Esquemas declarativos para las rutas de dominio |
| Tests API | Jest + supertest + mongodb-memory-server | Pruebas de integración |
| Tests web | Vitest (unitarios) · Playwright (e2e, Sprint 3) | Pruebas unitarias y e2e |
| Contenedores | Docker + docker-compose | Entornos reproducibles |
| CI/CD | GitHub Actions | Integrado con el repositorio |
| Despliegue | Railway + MongoDB Atlas | Despliegue desde GitHub |
| Observabilidad | Prometheus + Grafana (planificado) | Métricas y dashboards |

## Arquitectura del backend: módulos por dominio

```text
app/api/src/
├── config/          # env.js, db.js y auth.js (Better Auth, hash Argon2id)
├── middlewares/     # auth (authenticate, authorize), validate, error, rateLimit
├── utils/           # AppError, roles, validation (zod), password, dates (día en hora de Colombia)
├── modules/
│   ├── users/          # personal (dueño, veterinarios, auxiliares) y /users/vets
│   ├── clients/        # tutores (usuarios con rol client)
│   ├── pets/           # pacientes
│   ├── appointments/   # citas (agenda)
│   ├── records/        # historias clínicas (Sprint 3)
│   └── vaccinations/   # vacunas (Sprint 3)
├── seed.js · migrate-auth.js
├── app.js           # app de Express testeable
└── server.js        # conexión a la base de datos y listen
```

| Capa | Responsabilidad | No debe |
|---|---|---|
| Rutas | Definir URL, verbo y middlewares | Tener lógica de negocio |
| Controlador | Leer `req` y responder con `res` | Acceder directamente a Mongoose |
| Servicio | Aplicar reglas de negocio | Conocer `req` y `res` |
| Modelo | Esquema, validaciones e índices | — |

Better Auth maneja `/api/auth/*` antes de `express.json()` y guarda identidades, credenciales y sesiones en MongoDB. Los perfiles de VetCare siguen en Mongoose; el ObjectId es compartido con Better Auth para conservar las referencias de mascotas. `authenticate` valida la cookie y consulta el perfil actual para comprobar su rol y si sigue activo.

La autenticación usa `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out` y `GET /api/auth/get-session`. El cliente debe incluir credenciales en las llamadas cross-origin.

Las cuentas preexistentes se importan con `npm run auth:migrate` desde `app/api/`, antes de desplegar la nueva autenticación. La migración preserva IDs y hashes bcrypt.

### Flujo de una petición protegida

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as Router Express
    participant MW as Middlewares
    participant S as Servicio
    participant DB as MongoDB
    C->>R: POST /api/pets + cookie de sesión
    R->>MW: authenticate → authorize → validate
    MW-->>C: 401 / 403 / 400 si falla
    MW->>S: petsService.create(body)
    S->>DB: Pet.create()
    DB-->>S: documento
    S-->>C: 201 { pet }
```

## Arquitectura del frontend

```text
app/web/src/app/
├── core/        # auth (AuthService, guards), http (interceptores), api (un servicio por recurso),
│                # i18n/labels.ts, permissions (generado desde docs/permisos.json), models, ui, utils
├── shared/      # ui/ (directivas hlm*) y components/ (diálogos, estados, paginación, toasts)
├── layouts/     # public-layout (landing, login, registro) y portal-layout (sidebar por rol)
└── features/    # home, auth, dashboard, pets, clients, appointments, staff (lazy loading)
```

- Componentes standalone, `OnPush`, `inject()` y signals; control flow nuevo (`@if`, `@for`). Lo exige `angular-eslint` (RD-12).
- **Mismo origen:** el navegador solo habla con la web. En Docker, nginx reenvía `/api/*` y `/health` a la API; en desarrollo lo hace `proxy.conf.json` de `ng serve`. Por eso la cookie usa `SameSite=Lax` (`COOKIE_SAME_SITE`).
- `credentialsInterceptor` agrega `withCredentials` y `authErrorInterceptor` lleva a `/login?returnUrl=…` ante un 401. La sesión se carga con `provideAppInitializer` antes de la primera navegación.
- `authGuard`, `guestGuard` y `roleGuard(...)` mejoran la navegación; el backend sigue siendo quien autoriza las operaciones.
- El menú y los botones por rol leen `core/permissions/permissions.generated.ts`, que se genera desde `docs/permisos.json` (RD-09). `npm run check:design` falla si no están sincronizados.
- Fechas en locale `es-CO` y en hora de Colombia (`DATE_PIPE_DEFAULT_OPTIONS`, `core/utils/dates.ts`), sin importar la zona del navegador.

## Entornos

| Entorno | Base de datos | Cómo se levanta |
|---|---|---|
| Local | Mongo en Docker (`docker compose up -d` dentro de `app/`) | `npm run dev` en `app/api/` |
| Test / CI | mongodb-memory-server | `npm test` |
| Prueba en DigitalOcean | MongoDB Atlas o administrado de DO | App Platform con `.do/app.yaml` ([guía 11](./11-despliegue-digitalocean.md), [ADR-0005](./adr/0005-digitalocean-app-platform.md)) |
| Producción | MongoDB Atlas | Configurar `MONGO_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CORS_ORIGIN` y, solo si web y API van en dominios distintos, `COOKIE_SAME_SITE=none` |

## Decisiones de arquitectura (ADR)

- [ADR-0001 · MongoDB como base de datos](./adr/0001-mongodb.md)
- [ADR-0002 · Autenticación con Better Auth](./adr/0002-better-auth.md)
- [ADR-0003 · Monorepo](./adr/0003-monorepo.md)
- [ADR-0004 · Contraseñas con Argon2id](./adr/0004-argon2id.md)
- [ADR-0005 · DigitalOcean App Platform para el despliegue](./adr/0005-digitalocean-app-platform.md)

> Cuando el equipo tome una decisión técnica importante, agrega un ADR nuevo copiando [`adr/plantilla.md`](./adr/plantilla.md).
