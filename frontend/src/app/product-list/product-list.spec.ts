import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductListComponent } from './product-list';
import { API_URL } from '../config';

const product = (i: number) => ({
  _id: `p${i}`, name: `Tee ${i}`, price: 10 + i, stock: 3, sizes: ['M'],
  category: { _id: 'c1', name: 'Men', slug: 'men' }
});

describe('ProductListComponent (server-side pagination + filters)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProductListComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('asks the API for one page and loads the next page on click', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    http.expectOne(`${API_URL}/categories`).flush([{ _id: 'c1', name: 'Men', slug: 'men' }]);
    tick(300);

    const first = http.expectOne((r) => r.url === `${API_URL}/products`);
    expect(first.request.params.get('page')).toBe('1');
    expect(first.request.params.get('limit')).toBe('8');
    first.flush({ data: [product(1), product(2)], page: 1, limit: 8, total: 10, totalPages: 2 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tee 1');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');

    const next = [...fixture.nativeElement.querySelectorAll('app-pagination button')].find((b: any) => b.textContent.includes('Next')) as HTMLButtonElement;
    next.click();
    tick(300);
    expect(http.expectOne((r) => r.url === `${API_URL}/products`).request.params.get('page')).toBe('2');
  }));

  it('sends every filter to the server and goes back to page 1', fakeAsync(() => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    http.expectOne(`${API_URL}/categories`).flush([]);
    tick(300);
    http.expectOne((r) => r.url === `${API_URL}/products`).flush({ data: [], page: 1, limit: 8, total: 0, totalPages: 1 });

    const c = fixture.componentInstance;
    c.filters = { search: 'tee', category: 'men', sort: 'price_asc', minPrice: 5, maxPrice: 50, inStock: true };
    c.onFilterChange();
    tick(300);
    const req = http.expectOne((r) => r.url === `${API_URL}/products`);
    const p = req.request.params;
    expect([p.get('search'), p.get('category'), p.get('sort'), p.get('minPrice'), p.get('maxPrice'), p.get('inStock'), p.get('page')])
      .toEqual(['tee', 'men', 'price_asc', '5', '50', 'true', '1']);
  }));
});
