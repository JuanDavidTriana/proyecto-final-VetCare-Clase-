import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Appointment, AppointmentFilters, AppointmentInput, Paginated } from '../models/models';
import { toParams } from './params';

/** /api/appointments (HU-13, HU-14, HU-15). */
@Injectable({ providedIn: 'root' })
export class AppointmentsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/appointments';

  list(filters: AppointmentFilters = {}) {
    return this.http.get<Paginated<Appointment>>(this.base, { params: toParams({ ...filters }) });
  }

  create(input: AppointmentInput) {
    return this.http.post<{ appointment: Appointment }>(this.base, input).pipe(map((r) => r.appointment));
  }

  update(id: string, input: Partial<AppointmentInput>) {
    return this.http
      .patch<{ appointment: Appointment }>(`${this.base}/${id}`, input)
      .pipe(map((r) => r.appointment));
  }

  setStatus(id: string, status: 'done' | 'cancelled') {
    return this.http
      .patch<{ appointment: Appointment }>(`${this.base}/${id}/status`, { status })
      .pipe(map((r) => r.appointment));
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
