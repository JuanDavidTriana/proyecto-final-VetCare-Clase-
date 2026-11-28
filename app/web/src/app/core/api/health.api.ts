import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface HealthResponse {
  status: string;
  service: string;
  db: string;
  uptimeSeconds: number;
}

@Injectable({ providedIn: 'root' })
export class HealthApi {
  private readonly http = inject(HttpClient);
  readonly endpoint = '/health';

  get() {
    return this.http.get<HealthResponse>(this.endpoint);
  }
}
