import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Paginated, Pet, PetInput, Species } from '../models/models';
import { toParams } from './params';

export interface PetFilters {
  search?: string;
  species?: Species | '';
  owner?: string;
  page?: number;
  limit?: number;
}

/** /api/pets (HU-08, HU-09, HU-10). */
@Injectable({ providedIn: 'root' })
export class PetsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/pets';

  list(filters: PetFilters = {}) {
    return this.http.get<Paginated<Pet>>(this.base, { params: toParams({ ...filters }) });
  }

  get(id: string) {
    return this.http.get<{ pet: Pet }>(`${this.base}/${id}`).pipe(map((r) => r.pet));
  }

  create(input: PetInput) {
    return this.http.post<{ pet: Pet }>(this.base, input).pipe(map((r) => r.pet));
  }

  update(id: string, input: Partial<PetInput>) {
    return this.http.patch<{ pet: Pet }>(`${this.base}/${id}`, input).pipe(map((r) => r.pet));
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
