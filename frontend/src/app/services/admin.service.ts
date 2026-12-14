import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { Page, toParams } from './page';
import { Role, User } from './auth.service';

export interface Overview {
  days: number;
  totals: { revenue: number; orders: number; avgOrder: number; customers: number; products: number };
  ordersByStatus: { status: string; count: number }[];
  revenueByDay: { date: string; revenue: number; orders: number }[];
  topProducts: { productId: string; name: string; quantity: number; revenue: number }[];
  revenueByCategory: { category: string; revenue: number }[];
  lowStock: { _id: string; name: string; stock: number }[];
}

export interface Report {
  _id: string;
  periodStart: string;
  periodEnd: string;
  ordersCount: number;
  cancelledCount: number;
  revenue: number;
  itemsSold: number;
  topProducts: { name: string; quantity: number; revenue: number }[];
  requestedBy?: string;
  createdAt: string;
}

/** Dashboard, reports and user management (admin / staff screens). */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);

  overview(days = 30): Observable<Overview> {
    return this.http.get<Overview>(`${API_URL}/stats/overview`, { params: { days } });
  }

  reports(page = 1): Observable<Page<Report>> {
    return this.http.get<Page<Report>>(`${API_URL}/reports`, { params: toParams({ page, limit: 10 }) });
  }

  generateReport(from?: string, to?: string): Observable<{ jobId: string; status: string }> {
    return this.http.post<{ jobId: string; status: string }>(`${API_URL}/reports`, { from, to });
  }

  users(filters: { role?: string; search?: string; page?: number }): Observable<Page<User & { createdAt: string }>> {
    return this.http.get<Page<User & { createdAt: string }>>(`${API_URL}/users`, { params: toParams({ ...filters, limit: 10 }) });
  }

  setRole(id: string, role: Role): Observable<User> {
    return this.http.patch<User>(`${API_URL}/users/${id}/role`, { role });
  }
}
