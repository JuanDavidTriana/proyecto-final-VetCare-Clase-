import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { Role } from '../models/models';
import { AuthService } from './auth.service';

/** Exige sesión. Sin sesión lleva a /login conservando la ruta pedida (HU-11). */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Solo para visitantes (login y registro). Con sesión, va directo al portal. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/portal']) : true;
};

/** Exige uno de los roles indicados. Un rol sin acceso vuelve al inicio del portal (RD-09). */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
    return auth.hasRole(...roles) ? true : router.createUrlTree(['/portal']);
  };
}
