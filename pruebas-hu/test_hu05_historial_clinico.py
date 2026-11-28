"""Pruebas de Historia de Usuario: Historial clínico / atención médica de la mascota.

Estado actual del repositorio (verificado en app/api/src/app.js y pet-detail.component.html):
- El módulo `records` (/api/pets/:id/records, HU-16/HU-17) está planificado para el Sprint 3.
- Actualmente la ficha de la mascota (/portal/mascotas/:id) muestra la tarjeta
  "Historia clínica" con el texto "Próximamente: consultas y vacunas (Sprint 3)."
  y la tarjeta "Próximas citas".
"""

from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, OWNER_EMAIL, OWNER_PASSWORD, ui_login


@pytest.mark.api
@pytest.mark.hu05
class TestHistorialClinicoAPI:
    def test_endpoint_records_aun_no_habilitado_en_mvp(self, vet_api):
        pets = vet_api.get("/api/pets").json()["items"]
        assert len(pets) >= 1
        pet_id = pets[0]["id"]

        res = vet_api.get(f"/api/pets/{pet_id}/records")
        assert res.status_code == 404

    @pytest.mark.skip(
        reason="Pendiente Sprint 3 (HU-16/HU-17): endpoint /api/pets/:id/records aún no implementado en app/api"
    )
    def test_registrar_y_consultar_consulta_medica(self, vet_api):
        """RN-03 & RN-12: Solo vet crea consultas; vet se toma de la sesión; orden descendente."""
        pets = vet_api.get("/api/pets").json()["items"]
        pet_id = pets[0]["id"]

        create_res = vet_api.post(
            f"/api/pets/{pet_id}/records",
            json={
                "diagnosis": "Otitis externa leve",
                "treatment": "Limpieza ótica cada 12h por 7 días",
                "notes": "Control en una semana",
            },
        )
        assert create_res.status_code == 201

        list_res = vet_api.get(f"/api/pets/{pet_id}/records")
        assert list_res.status_code == 200
        assert len(list_res.json()["items"]) >= 1


@pytest.mark.e2e
@pytest.mark.hu05
class TestHistorialClinicoE2E:
    def test_ficha_mascota_muestra_seccion_historia_clinica_y_citas(
        self, page: Page, owner_api
    ):
        pets = owner_api.get("/api/pets").json()["items"]
        assert len(pets) >= 1
        pet = pets[0]

        ui_login(page, OWNER_EMAIL, OWNER_PASSWORD)
        page.goto(f"{BASE_URL}/portal/mascotas/{pet['id']}", wait_until="networkidle")

        expect(page.get_by_role("heading", name=pet["name"])).to_be_visible(timeout=10000)
        expect(page.get_by_role("heading", name="Próximas citas")).to_be_visible()
        expect(page.get_by_role("heading", name="Historia clínica")).to_be_visible()
        expect(
            page.get_by_text("Próximamente: consultas y vacunas (Sprint 3).")
        ).to_be_visible()

    @pytest.mark.skip(
        reason="Pendiente Sprint 3 (HU-16/HU-17): UI de línea de tiempo clínica aún no implementada"
    )
    def test_linea_de_tiempo_historia_clinica_en_ficha(self, page: Page, vet_api):
        """HU-17: Visualización de consultas registradas en la ficha de la mascota."""
        pets = vet_api.get("/api/pets").json()["items"]
        pet_id = pets[0]["id"]
        page.goto(f"{BASE_URL}/portal/mascotas/{pet_id}", wait_until="networkidle")
        expect(page.get_by_text("Otitis externa leve")).to_be_visible()
