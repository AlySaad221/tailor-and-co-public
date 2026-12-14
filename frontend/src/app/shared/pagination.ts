import { Component, computed, input, output } from '@angular/core';

/** Previous / next pager for server-side paginated lists. */
@Component({
  selector: 'app-pagination',
  styles: `
    nav { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 24px 0; flex-wrap: wrap; }
    .info { color: var(--muted); }
  `,
  template: `
    @if (totalPages() > 1) {
      <nav aria-label="Pagination">
        <button type="button" class="btn btn-secondary btn-small" [disabled]="page() <= 1" (click)="go(page() - 1)">← Previous</button>
        <span class="info" aria-live="polite">Page {{ page() }} of {{ totalPages() }} · {{ total() }} {{ label() }}</span>
        <button type="button" class="btn btn-secondary btn-small" [disabled]="page() >= totalPages()" (click)="go(page() + 1)">Next →</button>
      </nav>
    }
  `
})
export class Pagination {
  page = input.required<number>();
  totalPages = input.required<number>();
  total = input(0);
  label = input('results');
  pageChange = output<number>();

  readonly hasPages = computed(() => this.totalPages() > 1);

  go(page: number): void {
    if (page >= 1 && page <= this.totalPages()) this.pageChange.emit(page);
  }
}
