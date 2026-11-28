import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Paginated, StaffInput, StaffMember, VetOption } from '../models/models';
import { toParams } from './params';

export interface StaffFilters {
  search?: string;
  role?: 'vet' | 'assistant' | '';
  active?: boolean | '';
  page?: number;
  limit?: number;
}

/** /api/users (HU-05, HU-06) y /api/users/vets (D-05). */
@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/users';

  list(filters: StaffFilters = {}) {
    return this.http.get<Paginated<StaffMember>>(this.base, { params: toParams({ ...filters }) });
  }

  /** Veterinarios activos (id y nombre) para agendar. Lo puede usar todo el personal. */
  vets() {
    return this.http.get<{ items: VetOption[] }>(`${this.base}/vets`).pipe(map((r) => r.items));
  }

  create(input: StaffInput) {
    return this.http.post<{ user: StaffMember }>(this.base, input).pipe(map((r) => r.user));
  }

  update(id: string, input: Partial<StaffInput>) {
    return this.http.patch<{ user: StaffMember }>(`${this.base}/${id}`, input).pipe(map((r) => r.user));
  }
}
