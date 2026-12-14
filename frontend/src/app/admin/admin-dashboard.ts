import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService, Overview } from '../services/admin.service';
import { NotificationService } from '../services/notification.service';
import { ChartComponent } from '../shared/chart';

/** Analytics dashboard: KPIs + charts built from GET /stats/overview (MongoDB aggregations). */
@Component({
  selector: 'app-admin-dashboard',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink, ChartComponent],
  styles: `
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
    .head select { padding: 8px; border: 1px solid var(--border); border-radius: 5px; font: inherit; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .kpi { border: 1px solid #ddd; border-radius: 8px; padding: 16px; }
    .kpi span { display: block; color: var(--muted); font-size: 0.9em; }
    .kpi strong { font-size: 1.6em; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
    .card { border: 1px solid #ddd; border-radius: 8px; padding: 16px; min-width: 0; }
    .card h3 { margin: 0 0 12px; font-size: 1.1em; }
    .wide { grid-column: 1 / -1; }
    ul.low { margin: 0; padding-left: 18px; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
  `,
  template: `
    <div class="head">
      <p class="meta">Live store metrics. Updates when new orders arrive.</p>
      <label>Period
        <select [(ngModel)]="days" (ngModelChange)="load()" name="days">
          <option [ngValue]="7">Last 7 days</option>
          <option [ngValue]="30">Last 30 days</option>
          <option [ngValue]="90">Last 90 days</option>
        </select>
      </label>
    </div>

    @if (errorMessage()) { <p class="error-message" role="alert">{{ errorMessage() }}</p> }
    @if (loading() && !data()) { <p class="status">Loading dashboard…</p> }

    @if (data(); as d) {
      <section class="kpis" aria-label="Key figures">
        <div class="kpi"><span>Revenue</span><strong>{{ d.totals.revenue | currency }}</strong></div>
        <div class="kpi"><span>Orders</span><strong>{{ d.totals.orders }}</strong></div>
        <div class="kpi"><span>Average order</span><strong>{{ d.totals.avgOrder | currency }}</strong></div>
        <div class="kpi"><span>Customers</span><strong>{{ d.totals.customers | number }}</strong></div>
        <div class="kpi"><span>Products</span><strong>{{ d.totals.products | number }}</strong></div>
      </section>

      <div class="grid">
        <section class="card wide">
          <h3>Revenue per day</h3>
          <app-chart type="line" [money]="true" [labels]="dayLabels()" [datasets]="[{ label: 'Revenue', data: dayRevenue() }]"
            [summary]="'Revenue per day over the last ' + d.days + ' days, total ' + (d.totals.revenue | currency)" />
        </section>
        <section class="card">
          <h3>Orders by status</h3>
          <app-chart type="doughnut" [labels]="statusLabels()" [datasets]="[{ label: 'Orders', data: statusCounts() }]"
            [summary]="statusSummary()" />
        </section>
        <section class="card">
          <h3>Revenue by category</h3>
          <app-chart type="bar" [money]="true" [labels]="categoryLabels()" [datasets]="[{ label: 'Revenue', data: categoryRevenue() }]"
            summary="Revenue by category" />
        </section>
        <section class="card">
          <h3>Top products (units sold)</h3>
          <app-chart type="bar" [labels]="topLabels()" [datasets]="[{ label: 'Units', data: topUnits() }]" summary="Best selling products" />
        </section>
        <section class="card">
          <h3>Low stock</h3>
          @if (d.lowStock.length === 0) {
            <p class="meta">All products are well stocked.</p>
          } @else {
            <ul class="low">
              @for (p of d.lowStock; track p._id) {
                <li><a routerLink="/admin/products">{{ p.name }}</a> — {{ p.stock === 0 ? 'out of stock' : p.stock + ' left' }}</li>
              }
            </ul>
          }
        </section>
      </div>
    }
  `
})
export class AdminDashboard implements OnInit {
  private admin = inject(AdminService);

  days = 30;
  data = signal<Overview | null>(null);
  loading = signal(true);
  errorMessage = signal('');

  dayLabels = computed(() => this.data()?.revenueByDay.map((d) => d.date.slice(5)) ?? []);
  dayRevenue = computed(() => this.data()?.revenueByDay.map((d) => d.revenue) ?? []);
  statusLabels = computed(() => this.data()?.ordersByStatus.map((s) => s.status) ?? []);
  statusCounts = computed(() => this.data()?.ordersByStatus.map((s) => s.count) ?? []);
  statusSummary = computed(() => (this.data()?.ordersByStatus ?? []).map((s) => `${s.status}: ${s.count}`).join(', '));
  categoryLabels = computed(() => this.data()?.revenueByCategory.map((c) => c.category) ?? []);
  categoryRevenue = computed(() => this.data()?.revenueByCategory.map((c) => c.revenue) ?? []);
  topLabels = computed(() => this.data()?.topProducts.map((p) => p.name) ?? []);
  topUnits = computed(() => this.data()?.topProducts.map((p) => p.quantity) ?? []);

  constructor() {
    inject(NotificationService)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.type === 'order_placed') this.load();
      });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.admin.overview(this.days).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load the dashboard.');
        this.loading.set(false);
      }
    });
  }
}
