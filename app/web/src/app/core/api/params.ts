import { HttpParams } from '@angular/common/http';

/** Arma HttpParams ignorando los valores vacíos. */
export function toParams(query: Record<string, string | number | boolean | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
  }
  return params;
}
