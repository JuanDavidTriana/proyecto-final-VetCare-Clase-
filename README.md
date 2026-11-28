# VetCare

[![CI](https://github.com/JuanDavidTriana/proyecto-final-VetCare-Clase-/actions/workflows/ci.yml/badge.svg)](https://github.com/JuanDavidTriana/proyecto-final-VetCare-Clase-/actions/workflows/ci.yml)

Aplicación web para que una clínica veterinaria pequeña lleve el control de sus pacientes: tutores, mascotas, agenda, historia clínica y vacunas.

## Estructura

| Carpeta | Contenido |
|---|---|
| [`docs/`](./docs/README.md) | Documentación: visión, roles, historias, arquitectura, API, plan de trabajo y ADR |
| [`app/api/`](./app/api) | API REST con Node.js, Express, MongoDB y Better Auth |
| [`app/web/`](./app/web) | Landing y portal clínico con Angular, Spartan UI y Tailwind |
| [`app/`](./app) | `docker-compose.yml` y guía de despliegue local |

## Empezar

- Despliegue local con Docker: ver [`app/README-DESPLIEGUE.md`](./app/README-DESPLIEGUE.md).
- Despliegue de prueba con datos cargados y verificación automática: `./scripts/despliegue-test.sh` (o `.ps1` en PowerShell) → <http://localhost:4300>. Ver [la guía](./app/README-DESPLIEGUE.md#despliegue-de-prueba-stack-completo-con-datos-cargados).
- Desarrollo de la API: `cd app/api && npm ci && npm run dev`.
- Desarrollo de la web: `cd app/web && npm ci && npm start` (con proxy a la API en `localhost:3000`).
- Despliegue en DigitalOcean App Platform (HTTPS, desde el panel web): [`docs/11-despliegue-digitalocean.md`](./docs/11-despliegue-digitalocean.md) con [`.do/app.yaml`](./.do/app.yaml).
- Usuarios de prueba y flujo de trabajo: [`app/README-DESPLIEGUE.md`](./app/README-DESPLIEGUE.md#entrar-al-portal) y [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Integración continua

El workflow [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) corre en cada pull request y en cada push a `main` y `develop`:

- **API:** lint (`npm run lint`) y tests (`npm test`), incluida la matriz de permisos que lee `docs/permisos.json`.
- **Web:** lint con `angular-eslint` (RD-12), reglas de diseño y permisos sincronizados (`npm run check:design`), build de producción (falla también con advertencias, RD-16) y tests unitarios.

> ⚠️ `app/api/tests/ejemplo-prueba-fallida.test.js` **falla a propósito** (ejemplo de test desactualizado). Mientras exista, el job de la API queda en rojo; se arregla o se borra después de mostrarlo.

Regla del equipo: un cambio solo se integra a `develop` con el CI en verde. La protección de ramas que lo obliga se configura en T-01.
