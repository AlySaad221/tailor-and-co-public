import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { API_URL } from '../config';

export type Role = 'admin' | 'staff' | 'customer';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  address?: string;
}

export interface Session {
  accessToken: string;
  user: User;
}

/**
 * Session state.
 * - The access token (15 min) is kept in memory only, never in localStorage.
 * - The refresh token is an HTTP-only cookie set by the API; JavaScript cannot read it.
 * - On page load restoreSession() asks the API for a fresh access token using that cookie.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/auth`;
  private refreshing$: Observable<string | null> | null = null;

  readonly accessToken = signal<string | null>(null);
  readonly currentUser = signal<User | null>(null);
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  readonly role = computed(() => this.currentUser()?.role ?? null);
  readonly isStaff = computed(() => this.role() === 'admin' || this.role() === 'staff');
  readonly isAdmin = computed(() => this.role() === 'admin');

  get token(): string | null {
    return this.accessToken();
  }

  register(data: { name: string; email: string; password: string }): Observable<Session> {
    return this.http
      .post<Session>(`${this.apiUrl}/register`, data, { withCredentials: true })
      .pipe(tap((s) => this.setSession(s)));
  }

  login(credentials: { email: string; password: string }): Observable<Session> {
    return this.http
      .post<Session>(`${this.apiUrl}/login`, credentials, { withCredentials: true })
      .pipe(tap((s) => this.setSession(s)));
  }

  /** Gets a new access token with the refresh cookie. Parallel callers share one request. */
  refresh(): Observable<string | null> {
    if (!this.refreshing$) {
      this.refreshing$ = this.http.post<Session>(`${this.apiUrl}/refresh`, {}, { withCredentials: true }).pipe(
        tap((s) => this.setSession(s)),
        map((s) => s.accessToken),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => (this.refreshing$ = null)),
        shareReplay(1)
      );
    }
    return this.refreshing$;
  }

  /** Called once when the app starts (see app.config.ts). */
  restoreSession(): Observable<unknown> {
    // the old version kept the token in localStorage: remove it, it is no longer used
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {}
    return this.refresh();
  }

  logout(): Observable<unknown> {
    this.clearSession();
    return this.http.post(`${this.apiUrl}/logout`, {}, { withCredentials: true }).pipe(catchError(() => of(null)));
  }

  clearSession(): void {
    this.accessToken.set(null);
    this.currentUser.set(null);
  }

  private setSession(s: Session): void {
    this.accessToken.set(s.accessToken);
    this.currentUser.set(s.user);
  }
}
