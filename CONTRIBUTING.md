# Cómo contribuir a VetCare

Resumen operativo del flujo de trabajo. El marco completo (sprints, DoR, DoD, ceremonias) está en [`docs/07-scrum.md`](./docs/07-scrum.md) y las puertas de calidad en [`docs/10-plan-trabajo.md`](./docs/10-plan-trabajo.md#4-definition-of-done-ampliada).

## Ramas

```text
main ← develop ← feature/HU-12-pantallas-mascotas
```

- Se trabaja en ramas `feature/HU-XX-descripcion` o `fix/HU-XX-descripcion`, creadas desde `develop`.
- Todo cambio entra a `develop` por **Pull Request** con al menos **1 aprobación** y el **CI en verde**.
- Al cierre de cada sprint se hace merge de `develop` a `main` y se crea el tag `sprint-N`.
- Nada de push directo a `main` ni a `develop`.

## Commits

Commits convencionales y vinculados a la historia:

```text
feat(agenda): pantalla de agenda del día (HU-15)
fix(api): filtro de citas en hora de Colombia (HU-14, RN-15)
docs(plan): bitácora del Sprint 2
test(api): matriz de permisos desde permisos.json (RN-02)
```

Tipos: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.

## Antes de abrir el PR

```bash
# API
cd app/api && npm run lint && npm test

# Web
cd app/web && npm run lint && npm run check:design && npx ng build && npx ng test --watch=false
```

En la descripción del PR incluye: la historia (HU-XX), qué reglas RN/RD toca, cómo se probó y capturas si cambia la interfaz.

## Al terminar

Una tarea no está terminada hasta que queda en la bitácora de [`docs/10-plan-trabajo.md`](./docs/10-plan-trabajo.md#7-registro-de-tareas-terminadas) y se informa al equipo (puerta G9).

Si cambias permisos, actualiza `docs/permisos.json` y `docs/02-roles-permisos.md`, y ejecuta `npm run permissions:sync` en `app/web`.
