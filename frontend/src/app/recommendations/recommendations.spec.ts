import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { Recommendations } from './recommendations';

const rec = (id: string, reason = 'similar') => ({
  product: { _id: id, name: `Product ${id}`, price: 10, category: 'Men', sizes: ['M'], stock: 3 },
  score: 0.5,
  reason,
  matchedTerms: ['tshirt']
});

describe('Recommendations', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Recommendations],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows similar products with the reason label', async () => {
    const fixture = TestBed.createComponent(Recommendations);
    fixture.componentRef.setInput('productId', 'abc');
    fixture.detectChanges();
    await fixture.whenStable();

    http.expectOne((r) => r.url.endsWith('/products/abc/similar?limit=4')).flush([rec('1'), rec('2', 'bought_together')]);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('You may also like');
    expect(text).toContain('Product 1');
    expect(text).toContain('Often bought together');
  });

  it('similar mode hides itself when the request fails', async () => {
    spyOn(console, 'error');
    const fixture = TestBed.createComponent(Recommendations);
    fixture.componentRef.setInput('productId', 'abc');
    fixture.detectChanges();
    await fixture.whenStable();

    http.expectOne((r) => r.url.endsWith('/products/abc/similar?limit=4')).flush('x', { status: 500, statusText: 'err' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('section')).toBeNull();
  });

  it('home (forYou) shows the section with an error message when the request fails', async () => {
    spyOn(console, 'error');
    const fixture = TestBed.createComponent(Recommendations);
    fixture.componentRef.setInput('mode', 'forYou');
    fixture.detectChanges();
    await fixture.whenStable();

    http.expectOne((r) => r.url.endsWith('/recommendations?limit=4&variety=1')).flush('x', { status: 500, statusText: 'err' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Recommendations could not be loaded');
  });
});
