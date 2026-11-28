"""Pruebas de Historia de Usuario: Gestión de tutores / clientes (/api/clients)."""

from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from conftest import (
    BASE_URL,
    OWNER_EMAIL,
    OWNER_PASSWORD,
    api_login,
    make_http_client,
    ui_login,
    unique_phone,
    unique_suffix,
)


@pytest.mark.api
@pytest.mark.hu02
class TestTutoresAPI:
    def test_crear_tutor_con_contrasena_temporal_y_login(self, owner_api):
        suffix = unique_suffix()
        payload = {
            "name": f"Carlos Tutor {suffix}",
            "email": f"carlos.{suffix}@example.com",
            "phone": unique_phone(),
            "document": f"10{suffix[:6]}",
        }
        res = owner_api.post("/api/clients", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["client"]["email"] == payload["email"]
        assert data["client"]["role"] == "client"
        assert data.get("temporaryPassword"), "Debe devolver temporaryPassword una sola vez"

        # El tutor creado puede iniciar sesión con la contraseña temporal
        with make_http_client() as temp_client:
            login_res = api_login(temp_client, payload["email"], data["temporaryPassword"])
            assert login_res["user"]["email"] == payload["email"]

    def test_buscar_y_editar_tutor(self, owner_api):
        suffix = unique_suffix()
        create_res = owner_api.post(
            "/api/clients",
            json={
                "name": f"Lucía Gómez {suffix}",
                "email": f"lucia.{suffix}@example.com",
                "phone": unique_phone(),
            },
        )
        assert create_res.status_code == 201, create_res.text
        client_id = create_res.json()["client"]["id"]

        # Búsqueda por nombre
        list_res = owner_api.get("/api/clients", params={"search": suffix})
        assert list_res.status_code == 200
        items = list_res.json()["items"]
        assert any(c["id"] == client_id for c in items)

        # Edición de teléfono y nombre
        new_phone = unique_phone()
        patch_res = owner_api.patch(
            f"/api/clients/{client_id}",
            json={"name": f"Lucía Editada {suffix}", "phone": new_phone},
        )
        assert patch_res.status_code == 200, patch_res.text
        updated = patch_res.json()["client"]
        assert updated["name"] == f"Lucía Editada {suffix}"
        assert updated["phone"] == new_phone

        # Detalle incluye arreglo de mascotas
        detail_res = owner_api.get(f"/api/clients/{client_id}")
        assert detail_res.status_code == 200
        assert isinstance(detail_res.json()["client"]["pets"], list)

    @pytest.mark.parametrize(
        "bad_payload",
        [
            {"email": "solo-correo@example.com"},
            {"name": "A", "email": "correo-invalido"},
            {"name": "Nombre Válido", "email": "valido@example.com", "phone": "123"},
            {"name": "Nombre Válido", "email": "valido@example.com", "document": "12"},
        ],
    )
    def test_validaciones_campos_obligatorios_y_formato(self, owner_api, bad_payload):
        res = owner_api.post("/api/clients", json=bad_payload)
        assert res.status_code == 400

    def test_cliente_no_puede_listar_ni_crear_tutores(self, client_api):
        assert client_api.get("/api/clients").status_code == 403
        res = client_api.post(
            "/api/clients",
            json={"name": "No Permitido", "email": f"nop.{unique_suffix()}@example.com"},
        )
        assert res.status_code == 403


@pytest.mark.e2e
@pytest.mark.hu02
class TestTutoresE2E:
    def test_crear_y_buscar_tutor_en_portal(self, page: Page):
        suffix = unique_suffix()
        tutor_name = f"Tutor E2E {suffix}"
        tutor_email = f"tutor.e2e.{suffix}@example.com"

        ui_login(page, OWNER_EMAIL, OWNER_PASSWORD)
        page.goto(f"{BASE_URL}/portal/tutores", wait_until="networkidle")

        page.get_by_role("button", name="Registrar tutor").click()
        page.locator("#client-name").fill(tutor_name)
        page.locator("#client-email").fill(tutor_email)
        page.locator("#client-phone").fill(unique_phone())
        page.locator("#client-document").fill(f"90{suffix[:6]}")
        page.get_by_role("button", name="Guardar").click()

        # Debe mostrar el modal con la contraseña temporal generada
        expect(page.get_by_text("No se volverá a mostrar.")).to_be_visible(timeout=10000)
        page.get_by_role("button", name="Listo").click()

        # Buscar al tutor recién creado en la tabla
        page.locator("#clients-search").fill(suffix)
        expect(page.get_by_role("link", name=tutor_name)).to_be_visible(timeout=10000)
