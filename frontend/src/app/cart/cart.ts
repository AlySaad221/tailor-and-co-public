import { Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CartService } from '../services/cart.service';

@Component({
  selector: 'app-cart',
  imports: [CurrencyPipe, RouterLink],
  styles: `
    .row { display: flex; align-items: center; gap: 20px; padding: 16px 0; border-bottom: 1px solid #ddd; }
    .row img { width: 80px; height: 100px; object-fit: cover; border-radius: 5px; }
    .grow { flex: 1; }
    .grow h3 { margin: 0 0 6px; }
    .qty { display: flex; align-items: center; gap: 10px; }
    .qty button { width: 32px; height: 32px; border: 1px solid #ccc; background: #fff; border-radius: 5px; cursor: pointer; font-size: 1.1em; }
    .qty button:disabled { opacity: 0.4; cursor: not-allowed; }
    .line-total { width: 90px; text-align: right; }
    .summary { display: flex; justify-content: flex-end; align-items: center; gap: 24px; margin-top: 30px; font-size: 1.3em; }
  `,
  template: `
    <div class="page">
      <h2>Your cart</h2>
      @if (cart.items().length === 0) {
        <p class="status">Your cart is empty.</p>
        <p class="status"><a routerLink="/products" class="btn">Continue shopping</a></p>
      } @else {
        @for (item of cart.items(); track item.productId + item.size) {
          <div class="row">
            <img [src]="item.imageUrl" [alt]="item.name">
            <div class="grow">
              <h3>{{ item.name }}</h3>
              <p class="meta">Size {{ item.size }} · {{ item.price | currency }}</p>
            </div>
            <div class="qty">
              <button type="button" [disabled]="item.quantity <= 1" (click)="cart.setQuantity(item.productId, item.size, item.quantity - 1)">−</button>
              <span>{{ item.quantity }}</span>
              <button type="button" (click)="cart.setQuantity(item.productId, item.size, item.quantity + 1)">+</button>
            </div>
            <strong class="line-total">{{ item.price * item.quantity | currency }}</strong>
            <button type="button" class="btn-link" (click)="cart.remove(item.productId, item.size)">Remove</button>
          </div>
        }
        <div class="summary">
          <span>Total: <strong>{{ cart.total() | currency }}</strong></span>
          <a routerLink="/checkout" class="btn">Checkout</a>
        </div>
      }
    </div>
  `
})
export class Cart {
  cart = inject(CartService);
}
