import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminDashboard } from './admin-dashboard';
import { API_URL } from '../config';

describe('AdminDashboard', () => {
  it('shows KPIs and draws the charts from the aggregated API data', () => {
    TestBed.configureTestingModule({
      imports: [AdminDashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();

    const req = http.expectOne((r) => r.url === `${API_URL}/stats/overview`);
    expect(req.request.params.get('days')).toBe('30');
    req.flush({
      days: 30,
      totals: { revenue: 1234.5, orders: 12, avgOrder: 102.88, customers: 4, products: 7 },
      ordersByStatus: [{ status: 'pending', count: 3 }, { status: 'delivered', count: 9 }],
      revenueByDay: [{ date: '2026-12-01', revenue: 100, orders: 1 }],
      topProducts: [{ productId: 'p1', name: 'Tee', quantity: 5, revenue: 100 }],
      revenueByCategory: [{ category: 'Men', revenue: 1234.5 }],
      lowStock: [{ _id: 'p2', name: 'Jeans', stock: 0 }]
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('$1,234.50');
    expect(el.textContent).toContain('Jeans — out of stock');
    expect(el.querySelectorAll('canvas').length).toBe(4);
    expect(el.querySelector('canvas[aria-label*="pending: 3"]')).not.toBeNull();
  });
});
