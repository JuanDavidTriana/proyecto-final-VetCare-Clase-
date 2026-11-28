import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { authErrorInterceptor } from './auth-error.interceptor';
import { credentialsInterceptor } from './credentials.interceptor';

describe('Interceptores HTTP (HU-11)', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let router: Router;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([credentialsInterceptor, authErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => controller.verify());

  it('envía la cookie (withCredentials) en las llamadas a /api', () => {
    http.get('/api/pets').subscribe();
    const req = controller.expectOne('/api/pets');
    expect(req.request.withCredentials).toBe(true);
    req.flush({});
  });

  it('un 401 limpia la sesión y navega a /login con returnUrl', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/portal/agenda');
    auth.user.set({ id: '1', name: 'Ana', email: 'a@b.co', role: 'vet' });

    http.get('/api/appointments').subscribe({ error: () => undefined });
    controller.expectOne('/api/appointments').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(auth.user()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/portal/agenda' } });
  });

  it('un 401 del login (credenciales inválidas) no redirige', () => {
    const navigate = vi.spyOn(router, 'navigate');
    http.post('/api/auth/sign-in/email', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth/sign-in/email').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).not.toHaveBeenCalled();
  });
});
