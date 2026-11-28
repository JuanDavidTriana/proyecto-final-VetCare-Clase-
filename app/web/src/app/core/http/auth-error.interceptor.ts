import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * Un 401 de la API significa que la sesión ya no es válida (expiró, se cerró o el usuario fue desactivado):
 * se limpia la sesión local y se redirige a /login con la ruta actual en `returnUrl` (HU-11).
 * Las rutas de Better Auth se excluyen: un 401 al iniciar sesión es "credenciales inválidas".
 */
export const authErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((error: unknown) => {
      const isAuthRoute = req.url.startsWith('/api/auth/');
      if (error instanceof HttpErrorResponse && error.status === 401 && !isAuthRoute) {
        auth.clear();
        const returnUrl = router.url && !router.url.startsWith('/login') ? router.url : '/portal';
        void router.navigate(['/login'], { queryParams: { returnUrl } });
      }
      return throwError(() => error);
    }),
  );
};
