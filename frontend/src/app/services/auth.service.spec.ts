import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService, User } from './auth.service';
import { API_URL } from '../config';

const user: User = { _id: 'u1', name: 'Sara', email: 'sara@test.com', role: 'staff' };

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('login stores the access token in memory (not localStorage) and sends cookies', () => {
    auth.login({ email: 'sara@test.com', password: 'x' }).subscribe();
    const req = http.expectOne(`${API_URL}/auth/login`);
    expect(req.request.withCredentials).toBeTrue();
    req.flush({ accessToken: 'abc', user });

    expect(auth.token).toBe('abc');
    expect(auth.isStaff()).toBeTrue();
    expect(auth.isAdmin()).toBeFalse();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('parallel refresh calls share one request', () => {
    let a: string | null = null;
    let b: string | null = null;
    auth.refresh().subscribe((t) => (a = t));
    auth.refresh().subscribe((t) => (b = t));
    http.expectOne(`${API_URL}/auth/refresh`).flush({ accessToken: 'new', user });
    expect(a).toBe('new' as any);
    expect(b).toBe('new' as any);
  });

  it('a failed refresh clears the session', () => {
    auth.login({ email: 'a', password: 'b' }).subscribe();
    http.expectOne(`${API_URL}/auth/login`).flush({ accessToken: 'abc', user });

    let result: string | null = 'unset';
    auth.refresh().subscribe((t) => (result = t));
    http.expectOne(`${API_URL}/auth/refresh`).flush({ error: 'expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(result).toBeNull();
    expect(auth.isLoggedIn()).toBeFalse();
  });
});
