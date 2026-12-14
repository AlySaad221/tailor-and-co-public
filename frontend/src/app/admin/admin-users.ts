import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService } from '../services/admin.service';
import { AuthService, Role, User } from '../services/auth.service';
import { Page } from '../services/page';
import { Pagination } from '../shared/pagination';

type Row = User & { createdAt: string };

/** Super admin only: list users and change their role. */
@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, Pagination],
  styles: `td select { padding: 6px; border: 1px solid var(--border); border-radius: 5px; font: inherit; }`,
  template: `
    <div class="toolbar" role="search" aria-label="Filter users">
      <div class="field">
        <label for="u-search">Search</label>
        <input id="u-search" type="search" placeholder="name or email" [(ngModel)]="search" (ngModelChange)="typing$.next()" name="search">
      </div>
      <div class="field">
        <label for="u-role">Role</label>
        <select id="u-role" [(ngModel)]="role" (ngModelChange)="load(1)" name="role">
          <option value="">All</option>
          @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
        </select>
      </div>
    </div>
    <div aria-live="polite">
      @if (message()) { <p class="success-message">{{ message() }}</p> }
      @if (errorMessage()) { <p class="error-message" role="alert">{{ errorMessage() }}</p> }
    </div>
    <div class="table-wrap">
      <table class="table">
        <caption class="visually-hidden">Users</caption>
        <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Joined</th><th scope="col">Role</th></tr></thead>
        <tbody>
          @for (u of page().data; track u._id) {
            <tr>
              <td>{{ u.name }}</td>
              <td>{{ u.email }}</td>
              <td>{{ u.createdAt | date: 'mediumDate' }}</td>
              <td>
                <label class="visually-hidden" [for]="'role-' + u._id">Role of {{ u.name }}</label>
                <select [id]="'role-' + u._id" [ngModel]="u.role" (ngModelChange)="setRole(u, $event)" [disabled]="u._id === auth.currentUser()?._id" [name]="'role-' + u._id">
                  @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
                </select>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <app-pagination [page]="page().page" [totalPages]="page().totalPages" [total]="page().total" label="users" (pageChange)="load($event)" />
  `
})
export class AdminUsers implements OnInit {
  private admin = inject(AdminService);
  auth = inject(AuthService);

  readonly roles: Role[] = ['admin', 'staff', 'customer'];
  readonly typing$ = new Subject<void>();
  search = '';
  role = '';
  page = signal<Page<Row>>({ data: [], page: 1, limit: 10, total: 0, totalPages: 1 });
  message = signal('');
  errorMessage = signal('');

  constructor() {
    this.typing$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.load(1));
  }

  ngOnInit(): void {
    this.load(1);
  }

  load(page = this.page().page): void {
    this.admin.users({ search: this.search, role: this.role, page }).subscribe({
      next: (p) => this.page.set(p),
      error: () => this.errorMessage.set('Could not load users.')
    });
  }

  setRole(user: Row, role: Role): void {
    this.message.set('');
    this.errorMessage.set('');
    this.admin.setRole(user._id, role).subscribe({
      next: (updated) => {
        this.message.set(`${updated.name} is now ${updated.role}.`);
        this.page.update((p) => ({ ...p, data: p.data.map((u) => (u._id === updated._id ? { ...u, role: updated.role } : u)) }));
      },
      error: (error) => {
        this.errorMessage.set(error.error?.error ?? 'Could not change the role.');
        this.page.update((p) => ({ ...p, data: [...p.data] }));
      }
    });
  }
}
