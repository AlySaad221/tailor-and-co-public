import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { API_URL } from '../config';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.accessToken.set('old-token');
  });

  afterEach(() => backend.verify());

  it('adds the bearer token to API calls only', () => {
    http.get(`${API_URL}/orders/mine`).subscribe();
    http.get('https://example.com/other').subscribe();
    expect(backend.expectOne(`${API_URL}/orders/mine`).request.headers.get('Authorization')).toBe('Bearer old-token');
    expect(backend.expectOne('https://example.com/other').request.headers.has('Authorization')).toBeFalse();
  });

  it('on 401 refreshes the token once and retries the request', () => {
    let body: unknown;
    http.get(`${API_URL}/orders/mine`).subscribe((b) => (body = b));

    backend.expectOne(`${API_URL}/orders/mine`).flush({ error: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne(`${API_URL}/auth/refresh`)
      .flush({ accessToken: 'new-token', user: { _id: '1', name: 'A', email: 'a@a.com', role: 'customer' } });

    const retry = backend.expectOne(`${API_URL}/orders/mine`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    retry.flush({ data: [] });
    expect(body).toEqual({ data: [] });
  });
});
