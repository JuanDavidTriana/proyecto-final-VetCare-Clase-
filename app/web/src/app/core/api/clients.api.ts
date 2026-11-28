import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Client, ClientInput, Paginated } from '../models/models';
import { toParams } from './params';

export interface ClientFilters {
  search?: string;
  active?: boolean | '';
  page?: number;
  limit?: number;
}

/** /api/clients (HU-07, HU-12). */
@Injectable({ providedIn: 'root' })
export class ClientsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/clients';

  list(filters: ClientFilters = {}) {
    return this.http.get<Paginated<Client>>(this.base, { params: toParams({ ...filters }) });
  }

  get(id: string) {
    return this.http.get<{ client: Client }>(`${this.base}/${id}`).pipe(map((r) => r.client));
  }

  /** Si no se envía contraseña, el API devuelve una temporal una sola vez (HU-07). */
  create(input: ClientInput) {
    return this.http.post<{ client: Client; temporaryPassword?: string }>(this.base, input);
  }

  update(id: string, input: Partial<ClientInput>) {
    return this.http.patch<{ client: Client }>(`${this.base}/${id}`, input).pipe(map((r) => r.client));
  }
}
