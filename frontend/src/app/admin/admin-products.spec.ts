import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminProducts } from './admin-products';
import { AuthService, Role } from '../services/auth.service';
import { API_URL } from '../config';

describe('AdminProducts', () => {
  const render = (role: Role) => {
    TestBed.configureTestingModule({
      imports: [AdminProducts],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    TestBed.inject(AuthService).currentUser.set({ _id: '1', name: 'x', email: 'x@x.com', role });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminProducts);
    fixture.detectChanges();
    http.expectOne(`${API_URL}/categories`).flush([{ _id: 'c1', name: 'Men', slug: 'men' }]);
    http.expectOne((r) => r.url === `${API_URL}/products`).flush({
      data: [{ _id: 'p1', name: 'Tee', price: 10, stock: 2, sizes: ['M'], category: { _id: 'c1', name: 'Men', slug: 'men' } }],
      page: 1, limit: 10, total: 1, totalPages: 1
    });
    fixture.detectChanges();
    return fixture;
  };

  it('staff can edit but do not get a delete button', () => {
    const el: HTMLElement = render('staff').nativeElement;
    expect(el.querySelector('[aria-label="Edit Tee"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Delete Tee"]')).toBeNull();
  });

  it('admins get the delete button and the category list comes from the API', () => {
    const fixture = render('admin');
    expect(fixture.nativeElement.querySelector('[aria-label="Delete Tee"]')).not.toBeNull();
    expect(fixture.componentInstance.form.category).toBe('c1');
  });
});
