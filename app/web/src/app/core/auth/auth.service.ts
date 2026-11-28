import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { ENDPOINT_ACCESS, type EndpointId } from '../permissions/permissions.generated';
import { STAFF_ROLES, type Role, type SessionUser } from '../models/models';

interface SessionResponse {
  user: SessionUser;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

/**
 * Sesión del usuario (HU-11). Better Auth guarda la sesión en una cookie httpOnly:
 * aquí no se guarda ningún token, solo los datos del usuario en un signal.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/auth';

  readonly user = signal<SessionUser | null>(null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isStaff = computed(() => STAFF_ROLES.includes(this.role() as Role));

  /** Carga la sesión actual. Nunca falla: si no hay sesión, el usuario queda en null. */
  loadSession(): Observable<SessionUser | null> {
    return this.http.get<SessionResponse | null>(`${this.base}/get-session`).pipe(
      map((res) => res?.user ?? null),
      catchError(() => of(null)),
      tap((user) => this.user.set(user)),
    );
  }

  signIn(email: string, password: string): Observable<SessionUser> {
    return this.http
      .post<SessionResponse>(`${this.base}/sign-in/email`, { email, password })
      .pipe(
        map((res) => res.user),
        tap((user) => this.user.set(user)),
      );
  }

  /** Registro público: el backend siempre crea un usuario `client` (RN-04). */
  signUp(input: SignUpInput): Observable<SessionUser> {
    return this.http.post<SessionResponse>(`${this.base}/sign-up/email`, input).pipe(
      map((res) => res.user),
      tap((user) => this.user.set(user)),
    );
  }

  signOut(): Observable<void> {
    return this.http.post<unknown>(`${this.base}/sign-out`, {}).pipe(
      catchError(() => of(null)),
      map(() => undefined),
      tap(() => this.clear()),
    );
  }

  clear(): void {
    this.user.set(null);
  }

  hasRole(...roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  /**
   * ¿El rol actual puede usar este endpoint? Lee la matriz generada desde docs/permisos.json (RD-09).
   * Solo decide qué se muestra: quien autoriza de verdad es el backend.
   */
  can(endpoint: EndpointId): boolean {
    const role = this.role();
    if (!role) return false;
    return ENDPOINT_ACCESS[endpoint][role] !== 'deny';
  }
}
