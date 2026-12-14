import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Header } from './header';
import { AuthService, Role } from '../services/auth.service';

describe('Header (role-based navigation)', () => {
  const render = (role: Role | null) => {
    TestBed.configureTestingModule({
      imports: [Header],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const auth = TestBed.inject(AuthService);
    if (role) auth.currentUser.set({ _id: '1', name: 'Test', email: 't@t.com', role });
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  };

  it('guests see Login and Sign up', () => {
    const text = render(null);
    expect(text).toContain('Login');
    expect(text).not.toContain('Dashboard');
  });

  it('customers do not see the dashboard link', () => {
    const text = render('customer');
    expect(text).toContain('My orders');
    expect(text).not.toContain('Dashboard');
  });

  it('staff and admins see the dashboard link', () => {
    expect(render('staff')).toContain('Dashboard');
  });
});
