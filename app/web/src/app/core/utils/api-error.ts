import { HttpErrorResponse } from '@angular/common/http';

/** Error de la API traducido para la interfaz (AGENTS.md §5 Formularios y §7 Estados). */
export interface ApiError {
  status: number;
  message: string;
  fields: Record<string, string>;
}

const GENERIC: Record<number, string> = {
  0: 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  401: 'Tu sesión expiró. Vuelve a iniciar sesión.',
  403: 'No tienes permisos para esta acción.',
  404: 'No encontramos lo que buscas.',
  409: 'Ya existe un registro con esos datos.',
  500: 'Ocurrió un error inesperado. Inténtalo de nuevo.',
};

/**
 * Convierte la respuesta de error del backend en texto para la interfaz.
 * La API de dominio responde `{ mensaje, errores: [{ campo, mensaje }] }`; Better Auth responde `{ message, code }`.
 */
export function toApiError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) {
    return { status: 0, message: GENERIC[500], fields: {} };
  }
  const body = (error.error ?? {}) as {
    mensaje?: string;
    message?: string;
    errores?: { campo: string; mensaje: string }[];
  };
  const fields: Record<string, string> = {};
  for (const issue of body.errores ?? []) {
    if (issue.campo && !fields[issue.campo]) fields[issue.campo] = issue.mensaje;
  }
  const status = error.status;
  const fallback = GENERIC[status] ?? GENERIC[500];
  // Nunca mostramos errores técnicos: en 5xx y 403 siempre va el texto genérico.
  const message = status >= 500 || status === 403 || status === 0 ? fallback : (body.mensaje ?? fallback);
  return { status, message, fields };
}
