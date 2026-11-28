"""Pruebas de Historia de Usuario: Autenticación y cierre de sesión (Better Auth)."""

from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from conftest import (
    BASE_URL,
    CLIENT_EMAIL,
    CLIENT_PASSWORD,
    OWNER_EMAIL,
    OWNER_PASSWORD,
    STAFF_PASSWORD,
    VET_EMAIL,
    api_login,
    make_http_client,
    ui_login,
    unique_phone,
    unique_suffix,
)


@pytest.mark.api
@pytest.mark.hu01
class TestAutenticacionAPI:
    def test_healthcheck_publico(self, anon_api):
        res = anon_api.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["service"] == "VetCare API"
        assert isinstance(body["uptimeSeconds"], int)

    @pytest.mark.parametrize(
        "email,password,expected_role",
        [
            (OWNER_EMAIL, OWNER_PASSWORD, "owner"),
            (VET_EMAIL, STAFF_PASSWORD, "vet"),
            (CLIENT_EMAIL, CLIENT_PASSWORD, "client"),
        ],
    )
    def test_login_credenciales_validas(self, email, password, expected_role):
        with make_http_client() as client:
            data = api_login(client, email, password)
            assert data["user"]["email"] == email
            assert data["user"]["role"] == expected_role

            session_res = client.get("/api/auth/get-session")
            assert session_res.status_code == 200
            session_data = session_res.json()
            assert session_data["user"]["email"] == email

    def test_login_credenciales_invalidas(self, anon_api):
        res = anon_api.post(
            "/api/auth/sign-in/email",
            json={"email": OWNER_EMAIL, "password": "ClaveIncorrecta999"},
        )
        assert res.status_code in (400, 401)

    @pytest.mark.parametrize(
        "endpoint",
        [
            "/api/clients",
            "/api/pets",
            "/api/appointments",
            "/api/users",
            "/api/users/vets",
        ],
    )
    def test_acceso_denegado_sin_sesion(self, anon_api, endpoint):
        res = anon_api.get(endpoint)
        assert res.status_code == 401

    def test_registro_publico_siempre_crea_rol_client(self, anon_api):
        """RN-04: Aunque el body envíe role='owner', el registro público crea 'client'."""
        suffix = unique_suffix()
        email = f"tutor.qa.{suffix}@example.com"
        res = anon_api.post(
            "/api/auth/sign-up/email",
            json={
                "name": f"Tutor QA {suffix}",
                "email": email,
                "password": "QaPassword123",
                "phone": unique_phone(),
                "role": "owner",
            },
        )
        assert res.status_code in (200, 201), res.text
        body = res.json()
        assert body["user"]["role"] == "client"

    def test_cierre_de_sesion_invalida_rutas_protegidas(self):
        with make_http_client() as client:
            api_login(client, OWNER_EMAIL, OWNER_PASSWORD)
            assert client.get("/api/pets").status_code == 200

            signout = client.post("/api/auth/sign-out", json={})
            assert signout.status_code in (200, 204)

            after = client.get("/api/pets")
            assert after.status_code == 401


@pytest.mark.e2e
@pytest.mark.hu01
class TestAutenticacionE2E:
    def test_login_invalido_muestra_alerta(self, page: Page):
        page.goto(f"{BASE_URL}/login", wait_until="networkidle")
        page.locator("#login-email").fill(OWNER_EMAIL)
        page.locator("#login-password").fill("ClaveIncorrecta999")
        page.get_by_role("button", name="Ingresar").click()

        alert = page.locator('[role="alert"]')
        expect(alert).to_be_visible(timeout=10000)

    def test_login_exitoso_y_cierre_sesion(self, page: Page):
        ui_login(page, OWNER_EMAIL, OWNER_PASSWORD)
        expect(page.locator("#portal-sidebar")).to_be_visible()

        page.get_by_role("button", name="Cerrar sesión").click()
        page.wait_for_url(f"{BASE_URL}/login**", timeout=10000)

    def test_ruta_protegida_sin_sesion_redirige_con_return_url(self, page: Page):
        page.goto(f"{BASE_URL}/portal/mascotas", wait_until="networkidle")
        page.wait_for_url(f"{BASE_URL}/login**", timeout=10000)
        assert "returnUrl" in page.url
