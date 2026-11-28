# Pruebas de humo de VetCare (Python)

Comprueban, contra la URL desplegada, que lo esencial funciona después de cada despliegue: disponibilidad, HTTPS, seguridad de la infraestructura, sesión, permisos y API. Por defecto solo leen datos.

```bash
cd pruebas-humo
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt

VETCARE_OWNER_PASSWORD='<contraseña del dueño>' pytest -v
```

| Variable | Para qué | Por defecto |
|---|---|---|
| `VETCARE_URL` | URL del despliegue | `https://hiddecode.com` |
| `VETCARE_OWNER_EMAIL` / `VETCARE_OWNER_PASSWORD` | Sesión del dueño. Sin contraseña se omiten las pruebas con sesión | `owner@vetcare.dev` / — |
| `VETCARE_CLIENT_EMAIL` / `VETCARE_CLIENT_PASSWORD` | Tutor de demostración (`seed:demo`). Si no existe, esas pruebas se omiten | `maria@correo.dev` / `Cliente1234` |
| `VETCARE_ESCRITURA=1` | Crea una cita de prueba a 400 días, comprueba el choque de horario y la borra | apagado |

| Grupo | Qué verifica |
|---|---|
| Disponibilidad | `/health` con base conectada y en menos de 3 s; la SPA responde en cualquier ruta; JS y CSS cargan |
| HTTPS y dominio | `http` redirige a `https`; `www` redirige al dominio principal |
| Infraestructura | MongoDB (27017), Mongo Express (8081), API (3000) y web (4200) **no** son accesibles desde Internet; cabeceras `nosniff`, CSP y HSTS; sin `X-Powered-By`; CORS solo para el sitio; login rechazado desde otro origen |
| Autenticación | 401 sin sesión; mensaje genérico con credenciales inválidas; cookie `HttpOnly`, `Secure` y `SameSite=Lax`; rate limit de login activo |
| API (dueño) | Listados paginados y sin contraseñas (RN-16); `/users/vets` solo con id y nombre; mascotas con tutor; 400, 404 y validación en español; agenda en hora de Colombia (RN-15) |
| Rol tutor | Solo ve sus mascotas y no puede escribir (RN-01, D-01) |
| Escritura (opcional) | Agendar, choque de 30 min (RN-09), fecha pasada (RN-08) y limpieza |

Cada corrida inicia sesión 2 o 3 veces; el límite es de 20 intentos de login cada 10 minutos por IP.
