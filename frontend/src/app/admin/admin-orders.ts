import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ORDER_STATUSES, Order, OrderFilters, OrderService, OrderStatus } from '../services/order.service';
import { NotificationService } from '../services/notification.service';
import { Page } from '../services/page';
import { Pagination } from '../shared/pagination';

@Component({
  selector: 'app-admin-orders',
  imports: [CurrencyPipe, DatePipe, FormsModule, Pagination],
  styles: `
    ul { margin: 0; padding-left: 18px; }
    td select { padding: 6px; border: 1px solid var(--border); border-radius: 5px; font: inherit; }
  `,
  template: `
    <div class="toolbar" role="search" aria-label="Filter orders">
      <div class="field">
        <label for="o-search">Customer</label>
        <input id="o-search" type="search" placeholder="name or email" [(ngModel)]="filters.search" (ngModelChange)="typing$.next()" name="search">
      </div>
      <div class="field">
        <label for="o-status">Status</label>
        <select id="o-status" [(ngModel)]="filters.status" (ngModelChange)="load(1)" name="status">
          <option value="">All</option>
          @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
        </select>
      </div>
      <div class="field">
        <label for="o-from">From</label>
        <input id="o-from" type="date" [(ngModel)]="filters.from" (ngModelChange)="load(1)" name="from">
      </div>
      <div class="field">
        <label for="o-to">To</label>
        <input id="o-to" type="date" [(ngModel)]="filters.to" (ngModelChange)="load(1)" name="to">
      </div>
      <button type="button" class="btn btn-secondary btn-small" (click)="reset()">Reset</button>
    </div>

    <div aria-live="polite">
      @if (errorMessage()) { <p class="error-message" role="alert">{{ errorMessage() }}</p> }
      @if (!loading() && page().total === 0) { <p class="status">No orders match these filters.</p> }
    </div>
    <div class="table-wrap">
      <table class="table">
        <caption class="visually-hidden">Orders</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Customer</th><th scope="col">Items</th><th scope="col">Ship to</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead>
        <tbody>
          @for (o of page().data; track o._id) {
            <tr>
              <td>{{ o.createdAt | date: 'short' }}</td>
              <td>{{ customer(o) }}<br><span class="meta">{{ o.phone }}</span></td>
              <td>
                <ul>
                  @for (i of o.items; track i.product + i.size) { <li>{{ i.quantity }} × {{ i.name }} ({{ i.size }})</li> }
                </ul>
              </td>
              <td>{{ o.shippingAddress }}</td>
              <td>{{ o.total | currency }}</td>
              <td>
                <label class="visually-hidden" [for]="'status-' + o._id">Status of order {{ o._id.slice(-6) }}</label>
                <select [id]="'status-' + o._id" [ngModel]="o.status" (ngModelChange)="setStatus(o, $event)" [disabled]="o.status === 'cancelled'" [name]="'status-' + o._id">
                  @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
                </select>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <app-pagination [page]="page().page" [totalPages]="page().totalPages" [total]="page().total" label="orders" (pageChange)="load($event)" />
  `
})
export class AdminOrders implements OnInit {
  private orderService = inject(OrderService);

  readonly statuses = ORDER_STATUSES;
  readonly typing$ = new Subject<void>();
  filters: OrderFilters = { search: '', status: '', from: '', to: '' };
  page = signal<Page<Order>>({ data: [], page: 1, limit: 10, total: 0, totalPages: 1 });
  loading = signal(true);
  errorMessage = signal('');

  constructor() {
    this.typing$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.load(1));
    // new orders appear without reloading the page
    inject(NotificationService)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.type === 'order_placed') this.load();
      });
  }

  ngOnInit(): void {
    this.load(1);
  }

  load(page = this.page().page): void {
    this.loading.set(true);
    this.orderService.all({ ...this.filters, page, limit: 10 }).subscribe({
      next: (result) => {
        this.page.set(result);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load orders.');
        this.loading.set(false);
      }
    });
  }

  reset(): void {
    this.filters = { search: '', status: '', from: '', to: '' };
    this.load(1);
  }

  customer(o: Order): string {
    return typeof o.user === 'string' ? o.user : `${o.user.name} (${o.user.email})`;
  }

  setStatus(order: Order, status: OrderStatus): void {
    this.errorMessage.set('');
    this.orderService.updateStatus(order._id, status).subscribe({
      next: (updated) =>
        this.page.update((p) => ({ ...p, data: p.data.map((o) => (o._id === updated._id ? { ...o, status: updated.status } : o)) })),
      error: (error) => {
        this.errorMessage.set(error.error?.error ?? 'Could not update the order.');
        this.page.update((p) => ({ ...p, data: [...p.data] })); // re-render the select with the old value
      }
    });
  }
}
