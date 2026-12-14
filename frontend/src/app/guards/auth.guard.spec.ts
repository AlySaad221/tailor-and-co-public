import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authGuard, roleGuard } from './auth.guard';
import { AuthService, Role } from '../services/auth.service';

describe('route guards', () => {
  let auth: AuthService;
  const state = { url: '/admin/users' } as RouterStateSnapshot;
  const route = {} as ActivatedRouteSnapshot;
  const run = (guard: any) => TestBed.runInInjectionContext(() => guard(route, state));
  const loginAs = (role: Role) => auth.currentUser.set({ _id: '1', name: 'x', email: 'x@x.com', role });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
  });

  it('authGuard sends guests to /login with a return URL', () => {
    const result = run(authGuard) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/login?returnUrl=%2Fadmin%2Fusers');
  });

  it('roleGuard allows only the listed roles', () => {
    loginAs('staff');
    expect(run(roleGuard('admin', 'staff'))).toBeTrue();
    const denied = run(roleGuard('admin')) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(denied)).toBe('/');
    loginAs('customer');
    expect(run(roleGuard('admin', 'staff'))).not.toBeTrue();
  });
});
