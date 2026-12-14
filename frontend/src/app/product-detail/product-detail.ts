import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Product, ProductService, categoryName } from '../services/product.service';
import { CartService } from '../services/cart.service';
import { Recommendations } from '../recommendations/recommendations';

@Component({
  selector: 'app-product-detail',
  imports: [CurrencyPipe, FormsModule, RouterLink, Recommendations],
  styles: `
    .detail { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
    .detail-img { width: 100%; max-height: 640px; object-fit: contain; border: 1px solid #ddd; border-radius: 5px; }
    h2 { margin: 0 0 10px; font-size: 2em; }
    .price { font-size: 1.6em; font-weight: bold; margin: 0 0 16px; }
    .sizes { display: flex; gap: 8px; }
    .size { padding: 8px 16px; border: 1px solid #ccc; background: #fff; border-radius: 5px; cursor: pointer; }
    .size.active { background: #333; color: #fff; border-color: #333; }
    .field input { width: 100px; }
    .label { display: block; margin-bottom: 6px; font-weight: 600; }
    .back { display: inline-block; margin-bottom: 24px; }
    @media (max-width: 768px) { .detail { grid-template-columns: 1fr; } }
  `,
  template: `
    <div class="page">
      <a routerLink="/products" class="back">← Back to shop</a>
      @if (errorMessage()) {
        <p class="error-message">{{ errorMessage() }}</p>
      } @else if (loading()) {
        <p class="status">Loading…</p>
      }
      @if (product(); as p) {
        <div class="detail">
          <img [src]="p.imageUrl" [alt]="p.name" class="detail-img">
          <div>
            <h2>{{ p.name }}</h2>
            <p class="price">{{ p.price | currency }}</p>
            <p>{{ p.description }}</p>
            <p class="meta">{{ categoryName(p) }}</p>

            @if (p.stock > 0) {
              @if (p.stock <= 5) {
                <p class="error-message">Only {{ p.stock }} left in stock</p>
              }
              <div class="field">
                <span id="size-label" class="label">Size</span>
                <div class="sizes" role="group" aria-labelledby="size-label">
                  @for (s of p.sizes; track s) {
                    <button type="button" class="size" [class.active]="s === size()" [attr.aria-pressed]="s === size()" (click)="size.set(s)">{{ s }}</button>
                  }
                </div>
              </div>
              <div class="field">
                <label for="qty">Quantity</label>
                <input id="qty" type="number" min="1" [max]="p.stock" [ngModel]="quantity()" (ngModelChange)="setQuantity($event, p.stock)">
              </div>
              <button type="button" class="btn" (click)="addToCart(p)">Add to cart</button>
            } @else {
              <p class="error-message">Out of stock</p>
            }

            @if (added()) {
              <p class="success-message" role="status">Added to your cart. <a routerLink="/cart">View cart</a></p>
            }
          </div>
        </div>
        <app-recommendations mode="similar" [productId]="p._id" />
      }
    </div>
  `
})
export class ProductDetail {
  private route = inject(ActivatedRoute);
  private products = inject(ProductService);
  private cart = inject(CartService);

  readonly categoryName = categoryName;
  product = signal<Product | null>(null);
  loading = signal(true);
  errorMessage = signal('');
  size = signal('');
  quantity = signal(1);
  added = signal(false);

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id') ?? ''),
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set('');
          this.added.set(false);
        }),
        switchMap((id) =>
          this.products.getProductById(id).pipe(
            catchError(() => {
              this.errorMessage.set('Product not found.');
              return of(null);
            })
          )
        ),
        takeUntilDestroyed()
      )
      .subscribe((product) => {
        this.product.set(product);
        this.loading.set(false);
        if (product) {
          this.size.set(product.sizes[0] ?? '');
          this.quantity.set(1);
        }
      });
  }

  setQuantity(value: unknown, max: number): void {
    const n = Math.floor(Number(value)) || 1;
    this.quantity.set(Math.min(Math.max(n, 1), max, 99));
  }

  addToCart(p: Product): void {
    this.cart.add({
      productId: p._id,
      name: p.name,
      price: p.price,
      imageUrl: p.imageUrl,
      size: this.size(),
      quantity: this.quantity()
    });
    this.added.set(true);
  }
}
