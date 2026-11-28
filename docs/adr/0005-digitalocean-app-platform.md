# ADR-0005 · DigitalOcean App Platform para el despliegue

- **Estado:** Aceptada para el despliegue de prueba · Propuesta para producción (decide el equipo en el Sprint 4)
- **Fecha:** Sprint 2 (27 de noviembre de 2026)

## Contexto

El plan (`04-arquitectura.md`, HU-26) proponía Railway con MongoDB Atlas. El equipo quiere publicar ya una versión de prueba en DigitalOcean, desde su panel web, con HTTPS y sin administrar servidores.

## Decisión

- Usar **App Platform** con la configuración en `.do/app.yaml`:
  - `web` como **sitio estático** (Angular).
  - `api` como **servicio** desde `app/api/Dockerfile`.
  - `seed` como **job PRE_DEPLOY** de carga de datos.
- Un solo dominio con reglas de ingreso (`/api` y `/health` a la API, `/` a la web) para mantener el **mismo origen**, como con nginx en local.
- Base de datos: **MongoDB Atlas** (opción por defecto) o **MongoDB administrado de DigitalOcean** con su certificado en `MONGO_CA_CERT`.
- La API toma la IP real del cliente de la cabecera configurable `CLIENT_IP_HEADER` (`do-connecting-ip` en App Platform, `x-forwarded-for` detrás de nginx), tanto para el rate limit de Express como para Better Auth.

## Consecuencias

- ✅ HTTPS, despliegue desde GitHub en cada push y sin servidores que mantener.
- ✅ El sitio estático no consume una instancia; la API sí.
- ✅ Funciona igual el stack local (`docker-compose.yml`, `docker-compose.test.yml`): no hay código exclusivo de DigitalOcean, solo variables de entorno.
- ⚠️ App Platform no tiene IP de salida fija sin pago adicional, así que con Atlas hay que abrir el acceso a `0.0.0.0/0` (aceptable solo para prueba).
- ⚠️ El job de carga corre antes de cada despliegue; en producción debe cargar solo el dueño.
- ⚠️ Cambia la plataforma de HU-26: hay que actualizar el plan del Sprint 4 si el equipo la confirma.

## Alternativas consideradas

- **Railway + Atlas** (plan original): sigue siendo válida. App Platform se eligió porque el equipo ya trabaja con DigitalOcean.
- **Droplet con `docker-compose.test.yml`**: reutiliza todo, pero hay que administrar el servidor, el firewall y los certificados HTTPS a mano.
