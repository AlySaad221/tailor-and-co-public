import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config';

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  productCount?: number;
}

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/categories`;

  list(): Observable<Category[]> {
    return this.http.get<Category[]>(this.apiUrl);
  }

  create(name: string, description = ''): Observable<Category> {
    return this.http.post<Category>(this.apiUrl, { name, description });
  }
}
