import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { Page, toParams } from './page';

export type OrderStatus = 'pending' | 'shipped' | 'delivered' | 'cancelled';
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'shipped', 'delivered', 'cancelled'];

export interface OrderItem {
  product: string;
  name: string;
  price: number;
  imageUrl?: string;
  size: string;
  quantity: number;
}

export interface Order {
  _id: string;
  user: string | { _id: string; name: string; email: string };
  items: OrderItem[];
  total: number;
  shippingAddress: string;
  phone: string;
  paymentMethod: string;
  status: OrderStatus;
  createdAt: string;
}

export interface NewOrder {
  items: { productId: string; size: string; quantity: number }[];
  shippingAddress: string;
  phone: string;
}

export interface OrderFilters {
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/orders`;

  create(order: NewOrder): Observable<Order> {
    return this.http.post<Order>(this.apiUrl, order);
  }

  mine(page = 1, limit = 5): Observable<Page<Order>> {
    return this.http.get<Page<Order>>(`${this.apiUrl}/mine`, { params: toParams({ page, limit }) });
  }

  cancel(id: string): Observable<Order> {
    return this.http.patch<Order>(`${this.apiUrl}/${id}/cancel`, {});
  }

  all(filters: OrderFilters = {}): Observable<Page<Order>> {
    return this.http.get<Page<Order>>(this.apiUrl, { params: toParams(filters) });
  }

  updateStatus(id: string, status: OrderStatus): Observable<Order> {
    return this.http.patch<Order>(`${this.apiUrl}/${id}/status`, { status });
  }
}
