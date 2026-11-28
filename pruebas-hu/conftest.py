"""Configuración compartida y fixtures para pruebas funcionales, API (HTTPX) y E2E (Playwright)."""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from dotenv import load_dotenv
from playwright.sync_api import Page

load_dotenv()

BASE_URL = os.getenv("BASE_URL", "https://hiddecode.com").rstrip("/")

# Credenciales reales definidas en app/api/src/config/env.js y app/api/src/seed/demo-data.js
OWNER_EMAIL = os.getenv("OWNER_EMAIL", "owner@vetcare.dev")
OWNER_PASSWORD = os.getenv("OWNER_PASSWORD", "Admin1234")

VET_EMAIL = os.getenv("VET_EMAIL", "laura@vetcare.dev")
VET_ALT_EMAIL = os.getenv("VET_ALT_EMAIL", "andres@vetcare.dev")
ASSISTANT_EMAIL = os.getenv("ASSISTANT_EMAIL", "camila@vetcare.dev")
STAFF_PASSWORD = os.getenv("STAFF_PASSWORD", "Demo1234")

CLIENT_EMAIL = os.getenv("CLIENT_EMAIL", "maria@correo.dev")
CLIENT_ALT_EMAIL = os.getenv("CLIENT_ALT_EMAIL", "juan@correo.dev")
CLIENT_PASSWORD = os.getenv("CLIENT_PASSWORD", "Cliente1234")

BOGOTA_TZ = timezone(timedelta(hours=-5))


def unique_suffix() -> str:
    """Sufijo corto para aislar registros creados durante las pruebas."""
    return uuid.uuid4().hex[:8]


def unique_phone() -> str:
    """Teléfono válido de 10 dígitos requerido por utils/validation.js (`/^\\d{10}$/`)."""
    num = int(uuid.uuid4().int % 900000000) + 3000000000
    return str(num)


def future_iso_bogota(days_ahead: int = 2, hour: int = 10, minute: int = 0) -> str:
    """Fecha ISO-8601 futura en zona horaria de Colombia (America/Bogota, -05:00)."""
    target = datetime.now(BOGOTA_TZ) + timedelta(days=days_ahead)
    dt = target.replace(hour=hour, minute=minute, second=0, microsecond=0)
    return dt.isoformat()


def make_http_client() -> httpx.Client:
    """Crea un cliente HTTPX apuntando a BASE_URL con cookies persistentes."""
    return httpx.Client(base_url=BASE_URL, follow_redirects=True, timeout=20.0)


def api_login(client: httpx.Client, email: str, password: str) -> dict:
    """Autentica un usuario vía Better Auth (POST /api/auth/sign-in/email) y guarda la cookie."""
    res = client.post(
        "/api/auth/sign-in/email",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200, (
        f"Falló login API para {email}: {res.status_code} {res.text}"
    )
    return res.json()


def ui_login(page: Page, email: str, password: str) -> None:
    """Inicia sesión desde la pantalla /login de Angular y espera redirección a /portal."""
    page.goto(f"{BASE_URL}/login", wait_until="networkidle")
    page.locator("#login-email").fill(email)
    page.locator("#login-password").fill(password)
    page.get_by_role("button", name="Ingresar").click()
    page.wait_for_url(f"{BASE_URL}/portal**", timeout=15000)


@pytest.fixture(scope="session")
def base_url() -> str:
    return BASE_URL


@pytest.fixture()
def anon_api():
    with make_http_client() as client:
        yield client


@pytest.fixture(scope="session")
def owner_api():
    with make_http_client() as client:
        api_login(client, OWNER_EMAIL, OWNER_PASSWORD)
        yield client


@pytest.fixture(scope="session")
def vet_api():
    with make_http_client() as client:
        api_login(client, VET_EMAIL, STAFF_PASSWORD)
        yield client


@pytest.fixture(scope="session")
def assistant_api():
    with make_http_client() as client:
        api_login(client, ASSISTANT_EMAIL, STAFF_PASSWORD)
        yield client


@pytest.fixture(scope="session")
def client_api():
    with make_http_client() as client:
        api_login(client, CLIENT_EMAIL, CLIENT_PASSWORD)
        yield client
