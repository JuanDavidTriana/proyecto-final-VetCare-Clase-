import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import type { Role } from '../models/models';
import { AuthService } from './auth.service';
import { authGuard, guestGuard, roleGuard } from './auth.guards';

function run(guard: typeof authGuard, url = '/portal/agenda') {
  return TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
  );
}

describe('Guards (HU-11, RD-09)', () => {
  let auth: AuthService;
  let router: Router;

  const login = (role: Role) => auth.user.set({ id: '1', name: 'Ana', email: 'a@b.co', role });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  it('authGuard sin sesión redirige a /login con returnUrl', () => {
    const result = run(authGuard) as UrlTree;
    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fportal%2Fagenda');
  });

  it('authGuard con sesión deja pasar', () => {
    login('vet');
    expect(run(authGuard)).toBe(true);
  });

  it('guestGuard con sesión manda al portal', () => {
    login('client');
    expect(router.serializeUrl(run(guestGuard) as UrlTree)).toBe('/portal');
  });

  it('roleGuard bloquea al cliente en /portal/personal y deja pasar al dueño', () => {
    login('client');
    expect(router.serializeUrl(run(roleGuard('owner')) as UrlTree)).toBe('/portal');
    login('owner');
    expect(run(roleGuard('owner'))).toBe(true);
  });
});
