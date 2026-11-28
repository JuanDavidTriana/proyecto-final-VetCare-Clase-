import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';

const vet = { id: 'v1', name: 'Carlos Ruiz', email: 'vet@vetcare.dev', role: 'vet' as const };

describe('AuthService (HU-11)', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loadSession guarda el usuario de get-session y calcula el rol', () => {
    service.loadSession().subscribe();
    http.expectOne('/api/auth/get-session').flush({ user: vet, session: {} });
    expect(service.user()?.name).toBe('Carlos Ruiz');
    expect(service.role()).toBe('vet');
    expect(service.isStaff()).toBe(true);
  });

  it('loadSession sin sesión (null o error) deja el usuario en null y no falla', () => {
    let result: unknown = 'sin respuesta';
    service.loadSession().subscribe((u) => (result = u));
    http.expectOne('/api/auth/get-session').flush(null);
    expect(result).toBeNull();

    service.loadSession().subscribe((u) => (result = u));
    http.expectOne('/api/auth/get-session').flush({}, { status: 500, statusText: 'Error' });
    expect(service.user()).toBeNull();
  });

  it('signIn envía correo y contraseña y no guarda tokens en localStorage', () => {
    service.signIn('vet@vetcare.dev', 'Password123').subscribe();
    const req = http.expectOne('/api/auth/sign-in/email');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'vet@vetcare.dev', password: 'Password123' });
    req.flush({ user: vet, token: 'abc' });
    expect(service.isAuthenticated()).toBe(true);
    expect(localStorage.length).toBe(0);
  });

  it('signOut limpia la sesión aunque el API falle', () => {
    service.user.set(vet);
    service.signOut().subscribe();
    http.expectOne('/api/auth/sign-out').flush({}, { status: 500, statusText: 'Error' });
    expect(service.user()).toBeNull();
  });

  it('can() lee la matriz de permisos.json (RD-09)', () => {
    service.user.set({ ...vet, role: 'assistant' });
    expect(service.can('appointments.create')).toBe(true);
    expect(service.can('appointments.markDone')).toBe(false);
    expect(service.can('pets.delete')).toBe(false);
    service.user.set({ ...vet, role: 'client' });
    expect(service.can('pets.list')).toBe(true);
    expect(service.can('pets.create')).toBe(false);
    service.user.set({ ...vet, role: 'owner' });
    expect(service.can('pets.delete')).toBe(true);
  });
});
