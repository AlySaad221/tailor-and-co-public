import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-admin',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="page admin-page">
      <h2>{{ auth.isAdmin() ? 'Admin' : 'Staff' }} dashboard</h2>
      <nav class="subnav" aria-label="Dashboard sections">
        <a routerLink="/admin/overview" routerLinkActive="active">Overview</a>
        <a routerLink="/admin/products" routerLinkActive="active">Products</a>
        <a routerLink="/admin/orders" routerLinkActive="active">Orders</a>
        <a routerLink="/admin/reports" routerLinkActive="active">Reports</a>
        @if (auth.isAdmin()) {
          <a routerLink="/admin/users" routerLinkActive="active">Users</a>
        }
      </nav>
      <router-outlet />
    </div>
  `,
  styles: `
    .admin-page { width: 92%; max-width: 1300px; }
    .subnav { flex-wrap: wrap; }
  `
})
export class Admin {
  auth = inject(AuthService);
}
