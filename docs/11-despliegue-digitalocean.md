# 11 · Despliegue en DigitalOcean App Platform (desde el panel web)

Esta guía publica VetCare en una URL con HTTPS (`https://<nombre>.ondigitalocean.app`) usando el panel web de DigitalOcean. La configuración completa está en [`.do/app.yaml`](../.do/app.yaml). La decisión está en [ADR-0005](./adr/0005-digitalocean-app-platform.md).

> **Estado:** preparado para un despliegue **de prueba** con datos de demostración. Todavía no se ha ejecutado en DigitalOcean. Para producción faltan las tareas del Sprint 4 (sección 5 de esta guía).

## 1. Cómo queda

```mermaid
flowchart LR
  U["Navegador"] -->|HTTPS| I["Ingreso de App Platform<br/>un solo dominio"]
  I -- "/" --> W["web · sitio estático<br/>Angular (app/web)"]
  I -- "/api/*, /health" --> A["api · servicio<br/>Node + Express (app/api/Dockerfile)"]
  J["seed · job PRE_DEPLOY<br/>carga de datos"] --> M
  A --> M[("MongoDB<br/>Atlas o administrado de DO")]
```

- **Mismo origen.** La web y la API comparten dominio, así que la cookie de sesión funciona con `SameSite=Lax` y sin CORS, igual que con nginx en local.
- **Carga de datos.** Antes de cada despliegue corre el job `seed` (`node src/seed.js --demo`), que es idempotente.
- **IP real del cliente.** App Platform la pone en `do-connecting-ip`. `CLIENT_IP_HEADER=do-connecting-ip` hace que el límite de 20 intentos de login sea por persona y no compartido por toda la clase.

## 2. Antes de empezar

1. **Sube el código a GitHub.** App Platform despliega desde la rama `develop` del repo (incluido `.do/app.yaml`). Cuando sea producción, se cambia a `main`.
2. **Prepara la base de datos.** Elige una de las dos opciones.

   **Opción A · MongoDB Atlas (recomendada para prueba, tiene plan gratis M0)**
   1. Crea un clúster M0 en <https://cloud.mongodb.com>.
   2. En *Database Access*, crea un usuario con contraseña.
   3. En *Network Access*, agrega `0.0.0.0/0`. App Platform no tiene una IP de salida fija salvo que se pague esa opción, así que hay que permitir todas. Úsalo solo para prueba.
   4. En *Connect → Drivers*, copia la cadena `mongodb+srv://…`. Ese es el `MONGO_URI`.

   **Opción B · MongoDB administrado de DigitalOcean**
   1. En el panel ve a *Databases → Create → MongoDB* y nómbralo `vetcare-mongo`, en la misma región que la app (`nyc`).
   2. En `.do/app.yaml`, borra `MONGO_URI` (opción A), descomenta las líneas de la opción B y el bloque `databases` del final.

   La API recibe el certificado propio de DigitalOcean en `MONGO_CA_CERT` y lo usa sola (`config/db.js`).
3. **Genera la clave de sesiones** (64 caracteres):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

## 3. Crear la app en el panel web

1. Entra a <https://cloud.digitalocean.com> → **Create → App Platform**.
2. Elige **GitHub**, autoriza el acceso al repositorio `proyecto-final-VetCare-Clase-` y la rama `develop`.
3. DigitalOcean intentará detectar los componentes solo. Acepta y crea la app; en el paso siguiente se reemplaza todo por la configuración del repo. El primer despliegue puede fallar, y es normal.
4. En la app ve a **Settings → App Spec → Edit**, borra el contenido, pega el de [`.do/app.yaml`](../.do/app.yaml) y guarda.
5. En **Settings → api → Environment Variables** (y lo mismo en el componente **seed**), reemplaza los valores marcados con `CAMBIAR`:

   | Variable | Valor |
   |---|---|
   | `MONGO_URI` | La cadena de Atlas (opción A). En la opción B ya viene como `${db.DATABASE_URL}` |
   | `BETTER_AUTH_SECRET` | La clave del paso 2.3 |
   | `SEED_OWNER_PASSWORD` | La contraseña del dueño. Mínimo 8 caracteres, con mayúscula, minúscula y número |

   Marca las tres como **Encrypt**.
6. Guarda. App Platform despliega en este orden: construye `web` y `api`, corre el job `seed` y, si termina bien, publica.
7. En **Activity** revisa los registros. En el job `seed` deben aparecer las líneas `✔ Dueño creado`, `✔ Tutor …` y `✔ 6 cita(s)…`. En `api`: `Conectado a la base de datos`.

> Con la CLI se hace todo de una vez: `doctl apps create --spec .do/app.yaml`, poniendo antes los secretos en el archivo **sin subirlo a GitHub**.

## 4. Verificar

1. Abre la URL de la app (arriba en el panel). `https://<app>.ondigitalocean.app/health` debe responder `"db":"connected"`.
2. Corre las pruebas de carga de datos y humo desde tu PC:
   ```bash
   SEED_OWNER_PASSWORD='<la del paso 3.5>' node scripts/verificar-despliegue.mjs https://<app>.ondigitalocean.app
   ```
   ```powershell
   $env:SEED_OWNER_PASSWORD='<la del paso 3.5>'; node scripts\verificar-despliegue.mjs https://<app>.ondigitalocean.app
   ```
   Deben salir 24/24 comprobaciones correctas.
3. Entra al portal con los usuarios de demostración (`app/README-DESPLIEGUE.md`). El dueño entra con la contraseña que pusiste.

## 5. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El build de `web` falla con un error de versión de Node | Angular 22 pide Node ≥ 22.22.3 | `app/web/package.json` ya fija `engines.node: 22.x`. Si el buildpack trae una versión vieja, cambia a `24.x` |
| El job `seed` falla con `MongoServerSelectionError` | Atlas no deja entrar a la app | Revisa *Network Access* (`0.0.0.0/0`) y el usuario y la contraseña de `MONGO_URI` |
| `self signed certificate in certificate chain` | Opción B sin certificado | Agrega `MONGO_CA_CERT=${db.CA_CERT}` en `api` y en `seed` |
| El login responde 403 o dice que el origen no es de confianza | Se abrió por un dominio distinto de `${APP_URL}` | Usa el dominio principal de la app. Con dominio propio, `APP_URL` pasa a ser ese |
| 429 «Demasiados intentos» para todos a la vez | Falta `CLIENT_IP_HEADER=do-connecting-ip` | Agrégalo en `api` |
| `/portal/...` da 404 al recargar | Falta el `catchall_document` | Debe ser `index.html` en el componente `web` |

## 6. Qué falta para producción

- Cambiar la rama a `main` y el job a `node src/seed.js` (sin datos de demostración).
- Usar un dominio propio, una base de datos con copias de seguridad y acceso restringido, y secretos nuevos.
- Quitar la prueba que falla a propósito y exigir el CI en verde antes de cada despliegue (HU-26).
- Agregar métricas y logs (HU-27).
- Que el equipo confirme el ADR-0005, que reemplaza a Railway del plan original.
