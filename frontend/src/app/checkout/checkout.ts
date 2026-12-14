import { Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../services/cart.service';
import { AuthService } from '../services/auth.service';
import { OrderService } from '../services/order.service';

@Component({
  selector: 'app-checkout',
  imports: [CurrencyPipe, FormsModule, RouterLink],
  styles: `
    .layout { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
    .summary-line { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
    .total { font-size: 1.3em; margin-top: 16px; text-align: right; }
    @media (max-width: 768px) { .layout { grid-template-columns: 1fr; } }
  `,
  template: `
    <div class="page">
      <h2>Checkout</h2>
      <div class="layout">
        <form (ngSubmit)="placeOrder()" #checkoutForm="ngForm" novalidate>
          <div class="field">
            <label for="phone">Phone</label>
            <input id="phone" name="phone" type="tel" autocomplete="tel" [(ngModel)]="phone" #phoneCtrl="ngModel" required pattern="[0-9+\\- ]{7,20}"
              [attr.aria-invalid]="phoneCtrl.invalid && phoneCtrl.touched" aria-describedby="phone-error">
            @if (phoneCtrl.invalid && (phoneCtrl.touched || phoneCtrl.dirty)) {
              <p id="phone-error" class="field-error">{{ phoneCtrl.errors?.['required'] ? 'Phone is required.' : 'Use 7–20 digits (spaces, + and - allowed).' }}</p>
            }
          </div>
          <div class="field">
            <label for="address">Shipping address</label>
            <textarea id="address" name="address" rows="3" autocomplete="street-address" [(ngModel)]="address" #addressCtrl="ngModel" required minlength="5" maxlength="300"
              [attr.aria-invalid]="addressCtrl.invalid && addressCtrl.touched" aria-describedby="address-error"></textarea>
            @if (addressCtrl.invalid && (addressCtrl.touched || addressCtrl.dirty)) {
              <p id="address-error" class="field-error">Enter your full address (at least 5 characters).</p>
            }
          </div>
          <p class="meta">Payment: cash on delivery</p>
          <button type="submit" class="btn" [disabled]="!checkoutForm.form.valid || loading || cart.items().length === 0">{{ loading ? 'Placing order…' : 'Place order' }}</button>
          @if (errorMessage) {
            <p class="error-message" role="alert">{{ errorMessage }}</p>
          }
        </form>

        <div>
          <h3>Order summary</h3>
          @for (item of cart.items(); track item.productId + item.size) {
            <div class="summary-line">
              <span>{{ item.quantity }} × {{ item.name }} ({{ item.size }})</span>
              <span>{{ item.price * item.quantity | currency }}</span>
            </div>
          }
          <p class="total">Total: <strong>{{ cart.total() | currency }}</strong></p>
          <a routerLink="/cart">Edit cart</a>
        </div>
      </div>
    </div>
  `
})
export class Checkout {
  cart = inject(CartService);
  private auth = inject(AuthService);
  private orders = inject(OrderService);
  private router = inject(Router);

  phone = this.auth.currentUser()?.phone ?? '';
  address = this.auth.currentUser()?.address ?? '';
  loading = false;
  errorMessage = '';

  constructor() {
    if (this.cart.items().length === 0) this.router.navigate(['/cart']);
  }

  placeOrder(): void {
    this.loading = true;
    this.errorMessage = '';
    this.orders
      .create({
        items: this.cart.items().map((i) => ({ productId: i.productId, size: i.size, quantity: i.quantity })),
        shippingAddress: this.address,
        phone: this.phone
      })
      .subscribe({
        next: () => {
          this.cart.clear();
          this.router.navigate(['/orders']);
        },
        error: (error) => {
          this.loading = false;
          this.errorMessage = error.error?.error ?? 'Could not place the order. Please try again.';
        }
      });
  }
}
