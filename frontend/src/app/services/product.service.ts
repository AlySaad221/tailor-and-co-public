import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { Page, toParams } from './page';

export const SIZES = ['S', 'M', 'L', 'XL'];

export interface CategoryRef {
  _id: string;
  name: string;
  slug: string;
}

export interface Product {
  _id: string;
  name: string;
  description?: string;
  price: number;
  /** populated by the API; the recommender sends just the name */
  category: CategoryRef | string;
  sizes: string[];
  stock: number;
  imageUrl?: string;
}

export interface ProductInput {
  name: string;
  description?: string;
  price: number;
  category: string;
  sizes: string[];
  stock: number;
  imageUrl?: string;
}

export interface ProductFilters {
  search?: string;
  category?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  inStock?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export const categoryName = (p: Pick<Product, 'category'>): string =>
  typeof p.category === 'string' ? p.category : p.category?.name ?? '';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/products`;

  getProducts(filters: ProductFilters = {}): Observable<Page<Product>> {
    return this.http.get<Page<Product>>(this.apiUrl, { params: toParams(filters) });
  }

  getProductById(id: string): Observable<Product> {
    return this.http.get<Product>(`${this.apiUrl}/${id}`);
  }

  createProduct(product: ProductInput): Observable<Product> {
    return this.http.post<Product>(this.apiUrl, product);
  }

  updateProduct(id: string, product: Partial<ProductInput>): Observable<Product> {
    return this.http.patch<Product>(`${this.apiUrl}/${id}`, product);
  }

  deleteProduct(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  uploadImage(file: File): Observable<{ url: string; publicId: string }> {
    const form = new FormData();
    form.append('image', file);
    return this.http.post<{ url: string; publicId: string }>(`${API_URL}/uploads/image`, form);
  }
}
