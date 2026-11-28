"""
Pruebas de humo de VetCare contra el despliegue (por defecto https://hiddecode.com).

    pip install -r pruebas-humo/requirements.txt
    VETCARE_OWNER_PASSWORD='...' pytest pruebas-humo -v

Solo leen datos, salvo las marcadas `escritura` (VETCARE_ESCRITURA=1), que crean una cita de prueba
y la borran. Cada corrida inicia sesión 2 o 3 veces: el límite es de 20 intentos cada 10 minutos por IP.
"""
import os
import re
import socket
import time
from datetime import datetime, timedelta, timezone

import pytest
import requests

from conftest import BASE_URL, HOST, IS_HTTPS, IS_LOCAL, TIMEOUT, Client, find_password_keys

COLOMBIA = timezone(timedelta(hours=-5))
TODAY = datetime.now(COLOMBIA).strftime("%Y-%m-%d")
PAGINATED_KEYS = {"items", "total", "page", "limit", "pages"}


# ── 1. Disponibilidad ────────────────────────────────────────────────────────────

def test_health_responde_y_la_base_esta_conectada(anon):
    started = time.monotonic()
    res = anon.get("/health")
    elapsed = time.monotonic() - started

    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db"] == "connected", "La API no está conectada a MongoDB"
    assert isinstance(body["uptimeSeconds"], int)
    assert elapsed < 3, f"/health tardó {elapsed:.1f} s"


@pytest.mark.parametrize("path", ["/", "/login", "/portal", "/portal/agenda", "/portal/mascotas/123"])
def test_la_web_sirve_la_spa_en_cada_ruta(anon, path):
    res = anon.get(path)
    assert res.status_code == 200
    assert "<app-root" in res.text, f"{path} no devolvió la aplicación Angular (falta el fallback a index.html)"


def test_los_archivos_estaticos_cargan(anon):
    html = anon.get("/").text
    assets = re.findall(r'(?:src|href)="([^"]+\.(?:js|css))"', html)
    assert assets, "index.html no referencia archivos JS o CSS"
    for asset in assets:
        res = anon.get(f"/{asset.lstrip('/')}")
        assert res.status_code == 200, f"{asset} → {res.status_code}"


# ── 2. HTTPS y dominio ───────────────────────────────────────────────────────────

@pytest.mark.skipif(not IS_HTTPS or IS_LOCAL, reason="Solo aplica a un despliegue con dominio y HTTPS")
def test_http_redirige_a_https():
    res = requests.get(f"http://{HOST}/health", allow_redirects=False, timeout=TIMEOUT)
    assert res.status_code in (301, 302, 307, 308)
    assert res.headers["Location"].startswith(f"https://{HOST}")


@pytest.mark.skipif(not IS_HTTPS or IS_LOCAL or HOST.startswith("www."), reason="Solo con dominio propio")
def test_www_redirige_al_dominio_principal():
    try:
        res = requests.get(f"https://www.{HOST}/portal", allow_redirects=False, timeout=TIMEOUT)
    except requests.RequestException as error:
        pytest.skip(f"www.{HOST} no responde: {error.__class__.__name__}")
    assert res.status_code in (301, 308)
    assert res.headers["Location"] == f"https://{HOST}/portal"


# ── 3. Seguridad de la infraestructura ───────────────────────────────────────────

@pytest.mark.skipif(IS_LOCAL, reason="En local estos puertos sí pueden estar abiertos")
@pytest.mark.parametrize("port, servicio", [(27017, "MongoDB"), (8081, "Mongo Express"), (3000, "API directa"), (4200, "web sin proxy")])
def test_puertos_internos_cerrados_desde_internet(port, servicio):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(3)
        abierto = sock.connect_ex((HOST, port)) == 0
    assert not abierto, f"El puerto {port} ({servicio}) está abierto a Internet"


def test_cabeceras_de_seguridad(anon):
    headers = anon.get("/health").headers
    assert headers.get("X-Content-Type-Options") == "nosniff"
    assert "Content-Security-Policy" in headers
    assert "X-Powered-By" not in headers, "Express expone su versión"
    if IS_HTTPS:
        assert "max-age" in headers.get("Strict-Transport-Security", "")


def test_cors_solo_permite_el_origen_del_sitio(anon):
    propio = anon.options(
        "/api/pets", headers={"Origin": BASE_URL, "Access-Control-Request-Method": "GET"}
    )
    ajeno = anon.options(
        "/api/pets", headers={"Origin": "https://sitio-malicioso.example", "Access-Control-Request-Method": "GET"}
    )
    assert propio.headers.get("Access-Control-Allow-Origin") == BASE_URL
    assert propio.headers.get("Access-Control-Allow-Credentials") == "true"
    assert "Access-Control-Allow-Origin" not in ajeno.headers


def test_login_desde_un_origen_ajeno_se_rechaza():
    with Client() as session:
        session.headers["Origin"] = "https://sitio-malicioso.example"
        res = session.login("owner@vetcare.dev", "no-importa-1A")
    assert res.status_code in (401, 403), res.status_code
    assert "set-cookie" not in {k.lower() for k in res.headers}


# ── 4. Autenticación ─────────────────────────────────────────────────────────────

@pytest.mark.parametrize("path", ["/api/pets", "/api/clients", "/api/appointments", "/api/users", "/api/users/vets"])
def test_sin_sesion_la_api_responde_401(anon, path):
    assert anon.get(path).status_code == 401


def test_credenciales_invalidas_dan_mensaje_generico(anon):
    res = anon.login("nadie@vetcare.dev", "ClaveIncorrecta1")
    assert res.status_code == 401
    assert "nadie@vetcare.dev" not in res.text


def test_login_del_dueno_y_cookie_segura(owner):
    res = owner.login_response
    assert res.json()["user"]["role"] == "owner"
    assert not find_password_keys(res.json()), "La respuesta de login expone contraseñas (RN-16)"
    cookie = res.headers.get("Set-Cookie", "")
    assert "HttpOnly" in cookie, "La cookie de sesión debe ser HttpOnly"
    assert re.search(r"SameSite=Lax", cookie, re.I), "La cookie de sesión debe ser SameSite=Lax"
    if IS_HTTPS:
        assert "Secure" in cookie, "La cookie de sesión debe ser Secure en HTTPS"


def test_get_session_devuelve_al_dueno(owner):
    res = owner.get("/api/auth/get-session")
    assert res.status_code == 200
    assert res.json()["user"]["role"] == "owner"


def test_limite_de_intentos_de_login_esta_activo(anon):
    res = anon.login("nadie@vetcare.dev", "ClaveIncorrecta1")
    limit = res.headers.get("RateLimit-Limit") or res.headers.get("RateLimit-Policy", "")
    assert "20" in str(limit), f"No se ve el rate limit de login (cabeceras: {dict(res.headers)})"


# ── 5. API como dueño (solo lectura) ─────────────────────────────────────────────

@pytest.mark.parametrize(
    "path",
    ["/api/users?limit=5", "/api/clients?limit=5", "/api/pets?limit=5", f"/api/appointments?date={TODAY}&limit=5"],
)
def test_listados_responden_paginados_y_sin_contrasenas(owner, path):
    res = owner.get(path)
    assert res.status_code == 200
    body = res.json()
    assert PAGINATED_KEYS <= body.keys()
    assert not find_password_keys(body), f"{path} expone contraseñas (RN-16)"


def test_lista_de_veterinarios_solo_trae_id_y_nombre(owner):
    res = owner.get("/api/users/vets")
    assert res.status_code == 200
    for vet in res.json()["items"]:
        assert set(vet) == {"id", "name"}


def test_mascotas_traen_su_tutor(owner):
    for pet in owner.get("/api/pets?limit=20").json()["items"]:
        assert pet["tutor"] is None or set(pet["tutor"]) == {"id", "name", "phone"}


@pytest.mark.parametrize(
    "path, esperado",
    [("/api/pets/no-es-un-id", 400), ("/api/pets/000000000000000000000000", 404), ("/api/no-existe", 404)],
)
def test_errores_de_la_api(owner, path, esperado):
    assert owner.get(path).status_code == esperado


def test_validacion_devuelve_errores_por_campo_en_espanol(owner):
    res = owner.post("/api/pets", json={"name": ""})
    assert res.status_code == 400
    errores = {e["campo"]: e["mensaje"] for e in res.json()["errores"]}
    assert {"name", "species", "sex", "owner"} <= errores.keys()
    assert not any("Invalid input" in m for m in errores.values()), f"Mensajes en inglés: {errores}"


def test_filtro_de_agenda_acepta_el_dia_de_colombia(owner):
    res = owner.get(f"/api/appointments?date={TODAY}")
    assert res.status_code == 200
    for cita in res.json()["items"]:
        dia = datetime.fromisoformat(cita["date"].replace("Z", "+00:00")).astimezone(COLOMBIA)
        assert dia.strftime("%Y-%m-%d") == TODAY, f"La cita {cita['id']} no es de hoy en Colombia"


# ── 6. Rol tutor (si existen los usuarios de demostración) ──────────────────────

@pytest.mark.demo
def test_el_tutor_solo_ve_sus_mascotas_y_no_puede_escribir(client_user, owner):
    propias = {p["id"] for p in client_user.get("/api/pets").json()["items"]}
    todas = owner.get("/api/pets?limit=100").json()["items"]
    ajena = next((p for p in todas if p["id"] not in propias), None)

    assert client_user.post("/api/pets", json={"name": "X", "species": "dog", "sex": "M"}).status_code == 403
    assert client_user.get("/api/users").status_code == 403
    assert client_user.get("/api/clients").status_code == 403
    if ajena:
        assert client_user.get(f"/api/pets/{ajena['id']}").status_code == 404


# ── 7. Flujo de escritura (opcional) ─────────────────────────────────────────────

@pytest.mark.escritura
@pytest.mark.skipif(os.environ.get("VETCARE_ESCRITURA") != "1", reason="Define VETCARE_ESCRITURA=1 para crear y borrar una cita de prueba")
def test_agendar_detectar_choque_y_borrar_una_cita(owner):
    pets = owner.get("/api/pets?limit=1").json()["items"]
    vets = owner.get("/api/users/vets").json()["items"]
    if not pets or not vets:
        pytest.skip("Se necesita al menos una mascota y un veterinario activo")

    fecha = (datetime.now(COLOMBIA) + timedelta(days=400)).replace(hour=7, minute=0, second=0, microsecond=0)
    cita = {"pet": pets[0]["id"], "vet": vets[0]["id"], "date": fecha.isoformat(), "reason": "Prueba de humo"}
    creada = owner.post("/api/appointments", json=cita)
    assert creada.status_code == 201, creada.text
    cita_id = creada.json()["appointment"]["id"]
    try:
        choque = owner.post("/api/appointments", json={**cita, "date": (fecha + timedelta(minutes=15)).isoformat()})
        assert choque.status_code == 409, "Dos citas del mismo veterinario a 15 min deben chocar (RN-09)"
        pasado = owner.post("/api/appointments", json={**cita, "date": "2020-01-01T10:00:00-05:00"})
        assert pasado.status_code == 400, "Una cita en el pasado debe rechazarse (RN-08)"
    finally:
        assert owner.delete(f"/api/appointments/{cita_id}").status_code == 204
