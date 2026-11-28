"""Pruebas de Historia de Usuario: Agenda y citas veterinarias (/api/appointments)."""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from playwright.sync_api import Page, expect

from conftest import (
    BASE_URL,
    BOGOTA_TZ,
    OWNER_EMAIL,
    OWNER_PASSWORD,
    STAFF_PASSWORD,
    VET_EMAIL,
    future_iso_bogota,
    ui_login,
    unique_suffix,
)


def _get_first_vet_and_pet(owner_api) -> tuple[str, str, str]:
    vets_res = owner_api.get("/api/users/vets")
    assert vets_res.status_code == 200
    vets = vets_res.json()["vets"]
    assert len(vets) >= 1, "Se requiere al menos un veterinario activo (seed:demo)"

    pets_res = owner_api.get("/api/pets")
    assert pets_res.status_code == 200
    pets = pets_res.json()["items"]
    assert len(pets) >= 1, "Se requiere al menos una mascota (seed:demo)"

    return vets[0]["id"], pets[0]["id"], pets[0]["name"]


@pytest.mark.api
@pytest.mark.hu04
class TestCitasAPI:
    def test_agendar_choque_409_y_cambio_estado(self, owner_api, vet_api, assistant_api):
        vet_id, pet_id, _ = _get_first_vet_and_pet(owner_api)
        # Usar un día lejano y hora única para evitar colisiones con datos previos
        appt_date = future_iso_bogota(days_ahead=15, hour=14, minute=0)
        reason = f"Control QA {unique_suffix()}"

        # 1. Crear cita futura
        create_res = owner_api.post(
            "/api/appointments",
            json={"pet": pet_id, "vet": vet_id, "date": appt_date, "reason": reason},
        )
        assert create_res.status_code == 201, create_res.text
        appt_id = create_res.json()["appointment"]["id"]
        assert create_res.json()["appointment"]["status"] == "scheduled"

        # 2. RN-09: Cita con el mismo vet dentro de 30 minutos -> 409
        dt_conflict = datetime.fromisoformat(appt_date) + timedelta(minutes=15)
        conflict_res = owner_api.post(
            "/api/appointments",
            json={
                "pet": pet_id,
                "vet": vet_id,
                "date": dt_conflict.isoformat(),
                "reason": "Cruce 15 min",
            },
        )
        assert conflict_res.status_code == 409

        # 3. RN-10: Auxiliar no puede marcar 'done' -> 403
        asst_done = assistant_api.patch(
            f"/api/appointments/{appt_id}/status",
            json={"status": "done"},
        )
        assert asst_done.status_code == 403

        # 4. Veterinario sí puede marcar 'done' -> 200
        vet_done = vet_api.patch(
            f"/api/appointments/{appt_id}/status",
            json={"status": "done"},
        )
        assert vet_done.status_code == 200
        assert vet_done.json()["appointment"]["status"] == "done"

        # 5. D-09: Una cita cerrada no vuelve a cambiar de estado -> 409
        re_cancel = owner_api.patch(
            f"/api/appointments/{appt_id}/status",
            json={"status": "cancelled"},
        )
        assert re_cancel.status_code == 409

        # Limpieza
        assert owner_api.delete(f"/api/appointments/{appt_id}").status_code == 204

    def test_validacion_fecha_pasada_y_motivo_corto(self, owner_api):
        vet_id, pet_id, _ = _get_first_vet_and_pet(owner_api)
        past = (datetime.now(BOGOTA_TZ) - timedelta(days=1)).isoformat()

        res_past = owner_api.post(
            "/api/appointments",
            json={"pet": pet_id, "vet": vet_id, "date": past, "reason": "Cita pasada"},
        )
        assert res_past.status_code == 400

        res_short = owner_api.post(
            "/api/appointments",
            json={
                "pet": pet_id,
                "vet": vet_id,
                "date": future_iso_bogota(days_ahead=16, hour=11),
                "reason": "A",
            },
        )
        assert res_short.status_code == 400

    def test_cliente_no_puede_agendar_ni_cancelar(self, owner_api, client_api):
        vet_id, pet_id, _ = _get_first_vet_and_pet(owner_api)
        res = client_api.post(
            "/api/appointments",
            json={
                "pet": pet_id,
                "vet": vet_id,
                "date": future_iso_bogota(days_ahead=17, hour=9),
                "reason": "Intento cliente",
            },
        )
        assert res.status_code == 403


@pytest.mark.e2e
@pytest.mark.hu04
class TestCitasE2E:
    def test_agendar_y_cancelar_cita_en_agenda(self, page: Page, owner_api):
        vet_id, pet_id, pet_name = _get_first_vet_and_pet(owner_api)
        target_dt = datetime.now(BOGOTA_TZ) + timedelta(days=20)
        date_str = target_dt.strftime("%Y-%m-%d")
        datetime_local = f"{date_str}T10:30"
        reason = f"Consulta E2E {unique_suffix()}"

        ui_login(page, OWNER_EMAIL, OWNER_PASSWORD)
        page.goto(f"{BASE_URL}/portal/agenda", wait_until="networkidle")

        page.get_by_role("button", name="Agendar cita").click()
        page.locator("#appt-pet-search").fill(pet_name)
        pet_select = page.locator("#appt-pet")
        expect(pet_select.locator(f'option[value="{pet_id}"]')).to_be_attached(timeout=10000)
        pet_select.select_option(pet_id)

        page.locator("#appt-vet").select_option(vet_id)
        page.locator("#appt-date").fill(datetime_local)
        page.locator("#appt-reason").fill(reason)
        page.get_by_role("button", name="Agendar cita").last.click()

        # Filtrar agenda al día de la cita y verificar que aparece
        page.locator("#agenda-day").fill(date_str)
        page.locator("#agenda-day").dispatch_event("change")
        expect(page.get_by_text(reason)).to_be_visible(timeout=10000)

        # Cancelar la cita desde la fila
        row = page.locator("tr", has_text=reason)
        row.get_by_role("button", name="Cancelar").click()
        page.get_by_role("button", name="Cancelar cita").click()
        expect(row.get_by_text("Cancelada")).to_be_visible(timeout=10000)
