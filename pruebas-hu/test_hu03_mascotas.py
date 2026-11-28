"""Pruebas de Historia de Usuario: Gestión de mascotas vinculadas a un tutor (/api/pets)."""

from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from conftest import (
    BASE_URL,
    CLIENT_ALT_EMAIL,
    CLIENT_PASSWORD,
    OWNER_EMAIL,
    OWNER_PASSWORD,
    api_login,
    make_http_client,
    ui_login,
    unique_phone,
    unique_suffix,
)


def _create_temp_client(owner_api) -> dict:
    suffix = unique_suffix()
    res = owner_api.post(
        "/api/clients",
        json={
            "name": f"Tutor Mascota {suffix}",
            "email": f"tm.{suffix}@example.com",
            "phone": unique_phone(),
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["client"]


@pytest.mark.api
@pytest.mark.hu03
class TestMascotasAPI:
    def test_registrar_consultar_y_actualizar_mascota(self, owner_api):
        tutor = _create_temp_client(owner_api)
        suffix = unique_suffix()

        create_res = owner_api.post(
            "/api/pets",
            json={
                "name": f"Firulais {suffix}",
                "species": "dog",
                "breed": "Labrador",
                "sex": "M",
                "weightKg": 18.5,
                "owner": tutor["id"],
                "notes": "Alergia leve al pollo",
            },
        )
        assert create_res.status_code == 201, create_res.text
        pet = create_res.json()["pet"]
        assert pet["tutor"]["id"] == tutor["id"]
        assert pet["tutor"]["name"] == tutor["name"]

        # Consultar ficha
        get_res = owner_api.get(f"/api/pets/{pet['id']}")
        assert get_res.status_code == 200
        assert get_res.json()["pet"]["name"] == f"Firulais {suffix}"

        # Actualizar peso y notas (debe conservar tutor en respuesta)
        patch_res = owner_api.patch(
            f"/api/pets/{pet['id']}",
            json={"weightKg": 19.2, "notes": "Control mensual al día"},
        )
        assert patch_res.status_code == 200, patch_res.text
        updated = patch_res.json()["pet"]
        assert updated["weightKg"] == 19.2
        assert updated["tutor"]["id"] == tutor["id"]

        # Limpieza (solo owner puede eliminar: D-03)
        del_res = owner_api.delete(f"/api/pets/{pet['id']}")
        assert del_res.status_code == 204

    def test_validacion_owner_invalido_y_campos_requeridos(self, owner_api):
        # Owner con ObjectId inexistente -> 400
        res = owner_api.post(
            "/api/pets",
            json={
                "name": "Sin Tutor",
                "species": "cat",
                "sex": "F",
                "owner": "000000000000000000000000",
            },
        )
        assert res.status_code == 400

        # Peso negativo -> 400
        tutor = _create_temp_client(owner_api)
        bad_weight = owner_api.post(
            "/api/pets",
            json={
                "name": "Peso Malo",
                "species": "dog",
                "sex": "M",
                "weightKg": -3,
                "owner": tutor["id"],
            },
        )
        assert bad_weight.status_code == 400

    def test_aislamiento_cliente_y_permiso_eliminar(self, owner_api, vet_api, client_api):
        """RN-01: Un cliente solo ve sus mascotas y recibe 404 sobre mascotas ajenas."""
        # Mascota de maria@correo.dev vs juan@correo.dev
        with make_http_client() as juan_api:
            api_login(juan_api, CLIENT_ALT_EMAIL, CLIENT_PASSWORD)
            juan_pets = juan_api.get("/api/pets").json()["items"]
            assert len(juan_pets) >= 1
            juan_pet_id = juan_pets[0]["id"]

        # María no debe ver la mascota de Juan
        res_foreign = client_api.get(f"/api/pets/{juan_pet_id}")
        assert res_foreign.status_code == 404

        # Vet tampoco puede eliminar mascotas (D-03: solo owner)
        res_vet_del = vet_api.delete(f"/api/pets/{juan_pet_id}")
        assert res_vet_del.status_code == 403


@pytest.mark.e2e
@pytest.mark.hu03
class TestMascotasE2E:
    def test_registrar_y_ver_ficha_mascota(self, page: Page, owner_api):
        tutor = _create_temp_client(owner_api)
        suffix = unique_suffix()
        pet_name = f"Michi {suffix}"

        ui_login(page, OWNER_EMAIL, OWNER_PASSWORD)
        page.goto(f"{BASE_URL}/portal/mascotas", wait_until="networkidle")

        page.get_by_role("button", name="Registrar mascota").click()
        page.locator("#pet-tutor-search").fill(tutor["email"])

        # Esperar a que cargue la opción del tutor buscado
        owner_select = page.locator("#pet-owner")
        expect(owner_select.locator(f'option[value="{tutor["id"]}"]')).to_be_attached(timeout=10000)
        owner_select.select_option(tutor["id"])

        page.locator("#pet-name").fill(pet_name)
        page.locator("#pet-species").select_option("cat")
        page.locator("#pet-sex").select_option("F")
        page.locator("#pet-weight").fill("4.2")
        page.get_by_role("button", name="Guardar").click()

        # Buscar y abrir la ficha
        page.locator("#pets-search").fill(pet_name)
        pet_link = page.get_by_role("link", name=pet_name)
        expect(pet_link).to_be_visible(timeout=10000)
        pet_link.click()

        expect(page.get_by_role("heading", name=pet_name)).to_be_visible(timeout=10000)
        expect(page.get_by_text(tutor["name"])).to_be_visible()
