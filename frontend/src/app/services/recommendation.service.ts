import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { Product } from './product.service';

export type RecommendationReason = 'similar' | 'bought_together' | 'for_you' | 'popular';

export interface Recommendation {
  product: Product;
  score: number;
  reason: RecommendationReason;
  matchedTerms: string[];
}

export interface PersonalRecommendations {
  strategy: 'personalized' | 'popular';
  items: Recommendation[];
}

@Injectable({ providedIn: 'root' })
export class RecommendationService {
  private http = inject(HttpClient);

  similar(productId: string, limit = 4): Observable<Recommendation[]> {
    return this.http.get<Recommendation[]>(`${API_URL}/products/${productId}/similar?limit=${limit}`);
  }

  /** variety=true: the API draws a fresh selection from the best candidates on every call */
  forUser(limit = 4, variety = true): Observable<PersonalRecommendations> {
    return this.http.get<PersonalRecommendations>(`${API_URL}/recommendations?limit=${limit}${variety ? '&variety=1' : ''}`);
  }
}
