import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService, Report } from '../services/admin.service';
import { NotificationService } from '../services/notification.service';
import { Page } from '../services/page';
import { Pagination } from '../shared/pagination';

/**
 * Sales reports are built by a background job: "Generate" only queues the job (HTTP 202),
 * and the table refreshes when the "report ready" notification arrives over the WebSocket.
 * A report for the previous day is also made automatically every night (cron).
 */
@Component({
  selector: 'app-admin-reports',
  imports: [CurrencyPipe, DatePipe, FormsModule, Pagination],
  template: `
    <form class="toolbar" (ngSubmit)="generate()" aria-label="Generate a sales report">
      <div class="field">
        <label for="r-from">From</label>
        <input id="r-from" type="date" [(ngModel)]="from" name="from" required>
      </div>
      <div class="field">
        <label for="r-to">To</label>
        <input id="r-to" type="date" [(ngModel)]="to" name="to" required>
      </div>
      <button type="submit" class="btn btn-small" [disabled]="pending() || !from || !to || from > to">{{ pending() ? 'Generating in background…' : 'Generate report' }}</button>
    </form>
    <div aria-live="polite">
      @if (from && to && from > to) { <p class="field-error">"From" must be before "To".</p> }
      @if (message()) { <p class="success-message">{{ message() }}</p> }
      @if (errorMessage()) { <p class="error-message" role="alert">{{ errorMessage() }}</p> }
    </div>

    <div class="table-wrap">
      <table class="table">
        <caption class="visually-hidden">Sales reports</caption>
        <thead><tr><th scope="col">Period</th><th scope="col">Orders</th><th scope="col">Cancelled</th><th scope="col">Items sold</th><th scope="col">Revenue</th><th scope="col">Top product</th><th scope="col">Source</th></tr></thead>
        <tbody>
          @for (r of page().data; track r._id) {
            <tr>
              <td>{{ r.periodStart | date: 'mediumDate' }} – {{ r.periodEnd | date: 'mediumDate' }}</td>
              <td>{{ r.ordersCount }}</td>
              <td>{{ r.cancelledCount }}</td>
              <td>{{ r.itemsSold }}</td>
              <td>{{ r.revenue | currency }}</td>
              <td>{{ r.topProducts.length ? r.topProducts[0].name : '—' }}</td>
              <td>{{ r.requestedBy ? 'On demand' : 'Nightly schedule' }}</td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="status">No reports yet.</td></tr>
          }
        </tbody>
      </table>
    </div>
    <app-pagination [page]="page().page" [totalPages]="page().totalPages" [total]="page().total" label="reports" (pageChange)="load($event)" />
  `
})
export class AdminReports implements OnInit {
  private admin = inject(AdminService);

  from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  to = new Date().toISOString().slice(0, 10);
  page = signal<Page<Report>>({ data: [], page: 1, limit: 10, total: 0, totalPages: 1 });
  pending = signal(false);
  message = signal('');
  errorMessage = signal('');

  constructor() {
    inject(NotificationService)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.type === 'report_ready') {
          this.pending.set(false);
          this.message.set(n.message);
          this.load(1);
        }
      });
  }

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    this.admin.reports(page).subscribe({
      next: (p) => this.page.set(p),
      error: () => this.errorMessage.set('Could not load reports.')
    });
  }

  generate(): void {
    this.pending.set(true);
    this.message.set('');
    this.errorMessage.set('');
    // "to" is inclusive in the form, the API expects an exclusive end
    const end = new Date(this.to);
    end.setDate(end.getDate() + 1);
    this.admin.generateReport(new Date(this.from).toISOString(), end.toISOString()).subscribe({
      next: () => this.message.set('Report queued. You will be notified when it is ready.'),
      error: (error) => {
        this.pending.set(false);
        this.errorMessage.set(error.error?.error ?? 'Could not queue the report.');
      }
    });
  }
}
