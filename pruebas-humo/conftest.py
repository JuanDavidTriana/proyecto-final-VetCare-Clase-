"""
Configuración de las pruebas de humo de VetCare contra un despliegue real.

Variables de entorno:
  VETCARE_URL              URL pública (por defecto https://hiddecode.com)
  VETCARE_OWNER_EMAIL      correo del dueño (por defecto owner@vetcare.dev)
  VETCARE_OWNER_PASSWORD   contraseña del dueño (la de SEED_OWNER_PASSWORD). Sin ella se omiten las pruebas con sesión.
  VETCARE_CLIENT_EMAIL     tutor de demostración (por defecto maria@correo.dev)
  VETCARE_CLIENT_PASSWORD  su contraseña (por defecto Cliente1234)
  VETCARE_ESCRITURA=1      habilita las pruebas que crean y borran una cita de prueba
"""
import os
from urllib.parse import urlparse

import pytest
import requests

BASE_URL = os.environ.get("VETCARE_URL", "https://hiddecode.com").rstrip("/")
HOST = urlparse(BASE_URL).hostname or ""
IS_HTTPS = BASE_URL.startswith("https://")
IS_LOCAL = HOST in {"localhost", "127.0.0.1"}
TIMEOUT = 15


class Client(requests.Session):
    """Sesión HTTP que se comporta como el navegador: misma URL base, Origin del sitio y cookie de sesión."""

    def __init__(self):
        super().__init__()
        self.headers.update({"Origin": BASE_URL, "User-Agent": "vetcare-pruebas-humo/1.0"})

    def request(self, method, url, *args, **kwargs):
        if url.startswith("/"):
            url = f"{BASE_URL}{url}"
        kwargs.setdefault("timeout", TIMEOUT)
        return super().request(method, url, *args, **kwargs)

    def login(self, email, password):
        return self.post("/api/auth/sign-in/email", json={"email": email, "password": password})


def find_password_keys(value, path="$"):
    """Rutas de claves que parecen contraseñas o valores con forma de hash (RN-16)."""
    found = []
    if isinstance(value, dict):
        for key, child in value.items():
            if "password" in key.lower() or key.lower() == "hash":
                found.append(f"{path}.{key}")
            found += find_password_keys(child, f"{path}.{key}")
    elif isinstance(value, list):
        for i, child in enumerate(value):
            found += find_password_keys(child, f"{path}[{i}]")
    elif isinstance(value, str) and (value.startswith("$argon2") or value[:4] in {"$2a$", "$2b$", "$2y$"}):
        found.append(f"{path} (hash)")
    return found


@pytest.fixture
def anon():
    with Client() as session:
        yield session


@pytest.fixture(scope="session")
def owner_credentials():
    password = os.environ.get("VETCARE_OWNER_PASSWORD")
    if not password:
        pytest.skip("Define VETCARE_OWNER_PASSWORD para las pruebas con sesión del dueño")
    return os.environ.get("VETCARE_OWNER_EMAIL", "owner@vetcare.dev"), password


@pytest.fixture(scope="session")
def owner(owner_credentials):
    """Una sola sesión del dueño para toda la corrida (cuida el límite de 20 logins cada 10 min)."""
    session = Client()
    res = session.login(*owner_credentials)
    assert res.status_code == 200, f"El dueño no pudo iniciar sesión: {res.status_code} {res.text[:200]}"
    session.login_response = res
    yield session
    session.close()


@pytest.fixture(scope="session")
def client_user():
    session = Client()
    email = os.environ.get("VETCARE_CLIENT_EMAIL", "maria@correo.dev")
    password = os.environ.get("VETCARE_CLIENT_PASSWORD", "Cliente1234")
    res = session.login(email, password)
    if res.status_code != 200:
        session.close()
        pytest.skip(f"No existe el tutor de demostración {email} (carga npm run seed:demo para probar el rol tutor)")
    yield session
    session.close()
