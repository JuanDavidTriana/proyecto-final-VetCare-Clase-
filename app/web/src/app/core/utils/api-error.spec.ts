import { HttpErrorResponse } from '@angular/common/http';
import { toApiError } from './api-error';

describe('toApiError', () => {
  it('lee { mensaje, errores } del errorHandler de la API', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { mensaje: 'Datos inválidos', errores: [{ campo: 'name', mensaje: 'El nombre es requerido' }] },
    });
    expect(toApiError(err)).toEqual({ status: 400, message: 'Datos inválidos', fields: { name: 'El nombre es requerido' } });
  });

  it('no muestra errores técnicos en 403 ni 5xx', () => {
    expect(toApiError(new HttpErrorResponse({ status: 403, error: { mensaje: 'x' } })).message).toBe(
      'No tienes permisos para esta acción.',
    );
    expect(toApiError(new HttpErrorResponse({ status: 500, error: { mensaje: 'stack' } })).message).not.toContain('stack');
  });
});
