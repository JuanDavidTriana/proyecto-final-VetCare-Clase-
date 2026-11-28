# VetCare · Web (Angular + Spartan UI + Tailwind)

Landing pública y portal clínico de VetCare. Las reglas de diseño están en [`AGENTS.md`](./AGENTS.md) y el plan del portal en [`docs/09-plan-portal-clinico.md`](../../docs/09-plan-portal-clinico.md).

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200, con proxy de /api y /health hacia localhost:3000
```

La API debe estar corriendo (`cd ../api && npm run dev`). Ver [`../README-DESPLIEGUE.md`](../README-DESPLIEGUE.md).

## Comandos

| Comando | Qué hace | Puerta del plan |
|---|---|---|
| `npm run lint` | ESLint con `angular-eslint` (convenciones y accesibilidad de plantillas) | G1 · RD-12 |
| `npm run check:design` | Reglas de `AGENTS.md`: colores, botón primario, `aria-label`, traducciones, HTTP en `core/`, estilos del portal y permisos sincronizados | G4 · RD-01, 02, 04, 08, 09, 13, 14 |
| `npm run permissions:sync` | Regenera `src/app/core/permissions/permissions.generated.ts` desde `docs/permisos.json` | RD-09 |
| `npx ng build` | Build de producción (el CI falla también con advertencias) | RD-16 |
| `npx ng test --watch=false` | Tests unitarios con Vitest | G2 |

Si cambias `docs/permisos.json`, ejecuta `npm run permissions:sync` y sube el archivo generado: el build de Docker solo ve esta carpeta.

## Estructura

```text
src/app/
├── core/        # auth (servicio y guards), http (interceptores), api (un servicio por recurso),
│                # i18n/labels.ts, permissions (generado), models, ui/toast, utils (fechas, errores)
├── shared/
│   ├── ui/          # directivas hlm*: button, badge, card, input, label, skeleton, table
│   └── components/  # dialog, confirm-dialog, empty-state, error-state, form-field, pagination,
│                    # status-badge, toast-outlet, navbar y footer de la landing
├── layouts/     # public-layout (landing, login, registro) y portal-layout (sidebar por rol)
└── features/    # home, auth, dashboard, pets, clients, appointments, staff
```
