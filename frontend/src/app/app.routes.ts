import { Routes } from '@angular/router';
import { Home } from './home/home';
import { LoginComponent } from './login/login';
import { SignupComponent } from './signup/signup';
import { ProductListComponent } from './product-list/product-list';
import { ProductDetail } from './product-detail/product-detail';
import { Cart } from './cart/cart';
import { Checkout } from './checkout/checkout';
import { MyOrders } from './my-orders/my-orders';
import { authGuard, roleGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', component: Home, title: 'Tailor & Co' },
  { path: 'products', component: ProductListComponent, title: 'Shop | Tailor & Co' },
  { path: 'products/:id', component: ProductDetail, title: 'Product | Tailor & Co' },
  { path: 'cart', component: Cart, title: 'Cart | Tailor & Co' },
  { path: 'checkout', component: Checkout, canActivate: [authGuard], title: 'Checkout | Tailor & Co' },
  { path: 'orders', component: MyOrders, canActivate: [authGuard], title: 'My orders | Tailor & Co' },
  {
    // staff area, loaded lazily (customers never download it)
    path: 'admin',
    canActivate: [roleGuard('admin', 'staff')],
    loadComponent: () => import('./admin/admin').then((m) => m.Admin),
    title: 'Dashboard | Tailor & Co',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', loadComponent: () => import('./admin/admin-dashboard').then((m) => m.AdminDashboard) },
      { path: 'products', loadComponent: () => import('./admin/admin-products').then((m) => m.AdminProducts) },
      { path: 'orders', loadComponent: () => import('./admin/admin-orders').then((m) => m.AdminOrders) },
      { path: 'reports', loadComponent: () => import('./admin/admin-reports').then((m) => m.AdminReports) },
      {
        path: 'users',
        canActivate: [roleGuard('admin')],
        loadComponent: () => import('./admin/admin-users').then((m) => m.AdminUsers)
      }
    ]
  },
  { path: 'login', component: LoginComponent, title: 'Login | Tailor & Co' },
  { path: 'signup', component: SignupComponent, title: 'Sign up | Tailor & Co' },
  { path: '**', redirectTo: '' }
];
