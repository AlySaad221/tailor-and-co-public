import { Component, computed, inject, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';
import { Recommendation, RecommendationReason, RecommendationService } from '../services/recommendation.service';

const REASON_LABELS: Record<RecommendationReason, string> = {
  similar: 'Similar style',
  bought_together: 'Often bought together',
  for_you: 'Picked for you',
  popular: 'Popular'
};

/**
 * Shows product recommendations from the ML engine.
 * - mode="similar" + productId: products similar to the one being viewed
 * - mode="forYou": personalised picks for the logged-in user (popular products for guests)
 */
@Component({
  selector: 'app-recommendations',
  imports: [CurrencyPipe, RouterLink],
  styles: `
    section { margin-top: 48px; }
    .recs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px; }
    .rec-card { display: block; color: inherit; text-decoration: none; border: 1px solid #ddd; border-radius: 5px; padding: 12px; background: #fff; }
    .rec-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,.12); }
    .rec-card img { width: 100%; height: 220px; object-fit: cover; border-radius: 4px; display: block; margin-bottom: 8px; }
    .rec-card h3 { margin: 0 0 4px; font-size: 1em; }
    .rec-card .price { margin: 0; font-weight: bold; }
    h3.title { margin: 0 0 4px; font-size: 1.5em; }
    .hint { margin: 0 0 16px; color: #666; font-size: 0.9em; }
    .badge { display: inline-block; font-size: 0.75em; padding: 2px 8px; border-radius: 10px; background: #eee; margin-bottom: 6px; }
    .because { font-size: 0.8em; color: #666; margin: 0 0 6px; }
  `,
  template: `
    @if (items().length > 0 || mode() === 'forYou') {
      <section aria-label="Recommended products">
        <h3 class="title">{{ title() }}</h3>
        <p class="hint">{{ hint() }}</p>
        @if (failed()) {
          <p class="error-message" role="alert">Recommendations could not be loaded right now.</p>
        } @else if (items().length === 0) {
          <p class="hint">No recommendations yet: add some products first.</p>
        }
        <div class="recs-grid">
          @for (r of items(); track r.product._id) {
            <a class="rec-card" [routerLink]="['/products', r.product._id]">
              <img [src]="r.product.imageUrl" [alt]="r.product.name" >
              <span class="badge">{{ label(r) }}</span>
              <h3>{{ r.product.name }}</h3>
              @if (r.matchedTerms.length > 0) {
                <p class="because">Because: {{ r.matchedTerms.join(', ') }}</p>
              }
              <p class="price">{{ r.product.price | currency }}</p>
            </a>
          }
        </div>
      </section>
    }
  `
})
export class Recommendations {
  private service = inject(RecommendationService);

  mode = input<'similar' | 'forYou'>('similar');
  productId = input<string>('');
  limit = input(4);

  private result = toSignal(
    toObservable(computed(() => ({ mode: this.mode(), id: this.productId(), limit: this.limit() }))).pipe(
      switchMap(({ mode, id, limit }) => {
        if (mode === 'similar') {
          return id
            ? this.service.similar(id, limit).pipe(map((items) => ({ strategy: 'similar', items })))
            : of({ strategy: 'similar', items: [] as Recommendation[] });
        }
        return this.service.forUser(limit);
      }),
      // recommendations are a bonus: if the call fails the page just hides this section
      catchError((err) => {
        console.error('Recommendations request failed', err);
        return of({ strategy: 'error', items: [] as Recommendation[] });
      })
    ),
    { initialValue: { strategy: 'similar', items: [] as Recommendation[] } }
  );

  items = computed(() => this.result().items);
  failed = computed(() => this.result().strategy === 'error');

  title = computed(() => {
    if (this.mode() === 'similar') return 'You may also like';
    return 'Recommended for you';
  });

  hint = computed(() => {
    if (this.mode() === 'similar') return 'Matched by description, category and what other customers buy together.';
    return this.result().strategy === 'personalized'
      ? 'Based on the items you ordered before.'
      : 'Popular right now. Log in and place an order to get picks based on your taste.';
  });

  label(r: Recommendation): string {
    return REASON_LABELS[r.reason];
  }
}
