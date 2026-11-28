import { HttpInterceptorFn } from '@angular/common/http';

/** Envía la cookie de sesión de Better Auth en todas las llamadas a la API (HU-11). */
export const credentialsInterceptor: HttpInterceptorFn = (req, next) => {
  const isApi = req.url.startsWith('/api') || req.url.startsWith('/health');
  return next(isApi ? req.clone({ withCredentials: true }) : req);
};
