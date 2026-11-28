import { registerLocaleData } from '@angular/common';
import { DATE_PIPE_DEFAULT_OPTIONS } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';
import { authErrorInterceptor } from './core/http/auth-error.interceptor';
import { credentialsInterceptor } from './core/http/credentials.interceptor';
import { CLINIC_DATE_PIPE_TZ } from './core/utils/dates';

registerLocaleData(localeEsCo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([credentialsInterceptor, authErrorInterceptor])),
    // RD-15: fechas en español de Colombia y en hora de la clínica (America/Bogota).
    { provide: LOCALE_ID, useValue: 'es-CO' },
    { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: CLINIC_DATE_PIPE_TZ } },
    // La sesión se carga antes de la primera navegación, así los guards nunca ven un estado desconocido.
    provideAppInitializer(() => firstValueFrom(inject(AuthService).loadSession())),
  ],
};
