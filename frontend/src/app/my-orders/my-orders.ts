import { Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotificationService } from '../services/notification.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Order, OrderService } from '../services/order.service';
import { Pagination } from '../shared/pagination';

@Component({
  selector: 'app-my-orders',
  imports: [CurrencyPipe, DatePipe, RouterLink, Pagination],
  styles: `
    .order { border: 1px solid #ddd; border-radius: 5px; padding: 20px; margin-bottom: 20px; }
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
    ul { margin: 0 0 12px; padding-left: 20px; }
    .foot { display: flex; justify-content: space-between; align-items: center; }
  `,
  template: `
    <div class="page">
      <h2>My orders</h2>
      @if (errorMessage()) {
        <p class="error-message" role="alert">{{ errorMessage() }}</p>
      }
      @if (loading()) {
        <p class="status">Loading…</p>
      } @else if (orders().length === 0) {
        <p class="status">You have no orders yet.</p>
        <p class="status"><a routerLink="/products" class="btn">Start shopping</a></p>
      }
      @for (order of orders(); track order._id) {
        <div class="order">
          <div class="head">
            <span class="meta">{{ order.createdAt | date: 'medium' }}</span>
            <span [class]="'pill pill-' + order.status">{{ order.status }}</span>
          </div>
          <ul>
            @for (item of order.items; track item.product + item.size) {
              <li>{{ item.quantity }} × {{ item.name }} ({{ item.size }}) — {{ item.price * item.quantity | currency }}</li>
            }
          </ul>
          <p class="meta">Ship to: {{ order.shippingAddress }} · {{ order.phone }}</p>
          <div class="foot">
            <strong>Total: {{ order.total | currency }}</strong>
            @if (order.status === 'pending') {
              <button type="button" class="btn btn-danger btn-small" (click)="cancel(order)">Cancel order</button>
            }
          </div>
        </div>
      }
      <app-pagination [page]="page()" [totalPages]="totalPages()" [total]="total()" label="orders" (pageChange)="load($event)" />
    </div>
  `
})
export class MyOrders implements OnInit {
  private orderService = inject(OrderService);

  constructor() {
    // when staff change the status of one of my orders, refresh the list live
    inject(NotificationService)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.type === 'order_status') this.load(this.page());
      });
  }

  orders = signal<Order[]>([]);
  page = signal(1);
  totalPages = signal(1);
  total = signal(0);
  loading = signal(true);
  errorMessage = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    this.loading.set(true);
    this.orderService.mine(page).subscribe({
      next: (result) => {
        this.orders.set(result.data);
        this.page.set(result.page);
        this.totalPages.set(result.totalPages);
        this.total.set(result.total);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load your orders.');
        this.loading.set(false);
      }
    });
  }

  cancel(order: Order): void {
    if (!confirm('Cancel this order?')) return;
    this.orderService.cancel(order._id).subscribe({
      next: (updated) => this.orders.update((list) => list.map((o) => (o._id === updated._id ? updated : o))),
      error: (error) => this.errorMessage.set(error.error?.error ?? 'Could not cancel the order.')
    });
  }
}
