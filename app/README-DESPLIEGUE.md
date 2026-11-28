# Despliegue local de VetCare con Docker y WSL

Esta guía explica cómo levantar VetCare localmente en Windows usando Docker Desktop con integración WSL 2. La configuración de `docker-compose.yml` inicia MongoDB, Mongo Express, la API y la aplicación web.

> Esta configuración está pensada para desarrollo y demostración local, no para exponer el sistema a Internet. Usa credenciales de desarrollo y Mongo Express no tiene autenticación.

## Requisitos

- Windows con WSL 2 instalado y una distribución Linux disponible.
- Docker Desktop instalado y en ejecución, con integración WSL habilitada para la distribución que se usará.
- El repositorio clonado y accesible desde WSL.

En una terminal WSL, comprueba que Docker y Compose estén disponibles:

```bash
docker --version
docker compose version
```

Si Docker no responde, inicia Docker Desktop y revisa **Settings > Resources > WSL Integration**.

## Iniciar el proyecto

Abre la terminal de tu distribución WSL y entra en la carpeta `app` del repositorio. Si el repositorio está en el disco `C:`, la ruta desde WSL tendrá este formato:

```bash
cd "/mnt/c/Users/<USUARIO>/Github/proyecto-final-VetCare(Clase)/app"
```

Reemplaza `<USUARIO>` por el nombre de tu usuario de Windows. Si clonaste el repositorio dentro del sistema de archivos de Linux, usa la ruta donde lo guardaste, por ejemplo `cd ~/proyecto-final-VetCare(Clase)/app`.

Construye las imágenes e inicia los contenedores:

```bash
docker compose up -d --build
```

La primera ejecución puede tardar mientras Docker descarga imágenes e instala las dependencias. Para confirmar el estado:

```bash
docker compose ps
```

Espera a que MongoDB y la API aparezcan como `healthy`.

## Abrir y verificar la aplicación

- Aplicación web y portal clínico: <http://localhost:4200> (el portal está en <http://localhost:4200/portal>)
- API directa: <http://localhost:3000>. El navegador no la usa: nginx reenvía `/api/*` y `/health` desde `localhost:4200`, así la cookie de sesión funciona sin CORS (plan 09).
- Estado de la API y conexión a la base de datos: <http://localhost:4200/health>
- Administrador de MongoDB (Mongo Express): <http://localhost:8081>

La ruta `/health` debe responder con estado HTTP `200` e indicar `"db":"connected"`.

## Entrar al portal

Carga los usuarios de prueba (una sola vez; volver a ejecutarlo no duplica nada):

```bash
docker compose exec api npm run seed:demo
```

| Rol | Correo | Contraseña |
|---|---|---|
| Dueño | `owner@vetcare.dev` | `Admin1234` (o `SEED_OWNER_PASSWORD`) |
| Veterinaria | `laura@vetcare.dev` | `Demo1234` |
| Veterinario | `andres@vetcare.dev` | `Demo1234` |
| Auxiliar | `camila@vetcare.dev` | `Demo1234` |
| Tutora | `maria@correo.dev` | `Cliente1234` |

Cada rol ve solo su menú: el dueño gestiona el personal, el personal maneja agenda, mascotas y tutores, y el tutor ve sus mascotas y citas en modo lectura.

## Desarrollo sin Docker para la API y la web

```bash
# 1. Solo la base de datos
docker compose up -d mongo

# 2. API (otra terminal): http://localhost:3000
cd api && npm ci && npm run seed:demo && npm run dev

# 3. Web (otra terminal): http://localhost:4200
cd web && npm ci && npm start
```

`ng serve` usa `web/proxy.conf.json` para reenviar `/api` y `/health` a `localhost:3000`, igual que nginx en Docker.

Antes de abrir un PR, desde `web/`: `npm run lint`, `npm run check:design`, `npx ng build` y `npx ng test --watch=false`. Desde `api/`: `npm run lint` y `npm test`.

## Despliegue de prueba (stack completo con datos cargados)

Para mostrar o probar VetCare sin tocar tu entorno de desarrollo hay un despliegue aparte, `app/docker-compose.test.yml` (proyecto `vetcare-test`, puerto **4300**). Levanta MongoDB, **carga los datos de demostración automáticamente** (servicio `seed`), arranca la API y sirve la web con nginx. Solo se publica la web: la API llega por el proxy `/api`, igual que en producción.

```bash
# Desde la raíz del repositorio (WSL o Linux/macOS)
./scripts/despliegue-test.sh            # construye, levanta, carga datos y verifica
./scripts/despliegue-test.sh --reset    # borra los datos de prueba y empieza de cero
./scripts/despliegue-test.sh --down     # lo apaga (conserva los datos)
```

```powershell
# Desde PowerShell en Windows
.\scripts\despliegue-test.ps1           # -Reset y -Down funcionan igual
```

Al terminar, el script corre `scripts/verificar-despliegue.mjs`: **pruebas de carga de datos y humo** contra la URL desplegada (24 comprobaciones). Verifica que `/health` responde con la base conectada, que los cuatro usuarios de demostración entran con su rol, que se cargaron personal, tutores, mascotas y las citas de hoy, y que se cumplen las reglas de acceso (RN-01, RN-07, RN-16, D-01). Si algo falla, termina con código 1 y lista qué falló. Se puede correr solo, contra cualquier despliegue: `node scripts/verificar-despliegue.mjs http://localhost:4300`.

| Dato cargado | Cantidad |
|---|---|
| Dueño · veterinarios · auxiliar | 1 · 2 · 1 |
| Tutores · mascotas | 3 · 5 |
| Citas | 6 (1 atendida ayer, 4 programadas hoy, 1 mañana, en hora de Colombia) |

Las citas se crean relativas al día de la carga. Si vuelves a usar el despliegue otro día, la agenda de "hoy" estará vacía: usa `--reset` para recargar.

Variables opcionales: `TEST_WEB_PORT` (puerto), `TEST_PUBLIC_URL` (si lo abren desde otra máquina, por ejemplo `http://192.168.1.20:4300`) y `BETTER_AUTH_SECRET`. El despliegue de prueba se sirve por `http`, por eso usa `COOKIE_SECURE=false`; **no lo uses así en producción**.

## Comandos útiles

Ejecuta estos comandos desde la carpeta `app`:

```bash
# Ver el estado de los servicios
docker compose ps

# Seguir los registros de todos los servicios
docker compose logs -f

# Ver los registros de un servicio específico
docker compose logs -f api

# Detener los servicios y conservar los datos de MongoDB
docker compose down

# Volver a construir y recrear los servicios
docker compose up -d --build
```

Los datos de MongoDB se conservan en el volumen Docker `mongo_data` al ejecutar `docker compose down`. Para borrar también ese volumen y todos los datos de la base de datos, ejecuta `docker compose down -v`; esta acción es irreversible.

## Configuración de desarrollo

Compose define puertos, credenciales de MongoDB y una clave de autenticación de desarrollo por defecto. No publiques esta configuración en un servidor ni reutilices esos valores para producción. La clave puede sobrescribirse antes de iniciar los contenedores:

```bash
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
docker compose up -d --build
```

Para un despliegue real se deben configurar secretos y credenciales seguras, habilitar autenticación para las herramientas administrativas y revisar los puertos expuestos y las reglas de red.

## Solución de problemas

- **`docker: command not found` en WSL:** inicia Docker Desktop y habilita la integración WSL para tu distribución en sus ajustes.
- **Un contenedor no inicia o queda en `unhealthy`:** consulta `docker compose ps` y `docker compose logs <servicio>`, donde `<servicio>` puede ser `mongo`, `api`, `web` o `mongo-express`.
- **Un puerto ya está en uso:** libera el puerto local correspondiente (`27017`, `3000`, `4200` o `8081`) y vuelve a iniciar Compose.
- **Cambiaste código o configuración de construcción:** vuelve a ejecutar `docker compose up -d --build`.
