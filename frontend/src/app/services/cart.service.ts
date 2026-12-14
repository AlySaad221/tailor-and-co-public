import { Injectable, computed, signal } from '@angular/core';

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  imageUrl?: string;
  size: string;
  quantity: number;
}

const KEY = 'cart';
const MAX_QTY = 99;

@Injectable({ providedIn: 'root' })
export class CartService {
  readonly items = signal<CartItem[]>(this.load());
  readonly count = computed(() => this.items().reduce((sum, i) => sum + i.quantity, 0));
  readonly total = computed(() => this.items().reduce((sum, i) => sum + i.price * i.quantity, 0));

  add(item: CartItem): void {
    const items = [...this.items()];
    const existing = items.find((i) => i.productId === item.productId && i.size === item.size);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + item.quantity, MAX_QTY);
    } else {
      items.push({ ...item });
    }
    this.update(items);
  }

  setQuantity(productId: string, size: string, quantity: number): void {
    const q = Math.min(Math.max(Math.floor(quantity), 1), MAX_QTY);
    this.update(this.items().map((i) => (i.productId === productId && i.size === size ? { ...i, quantity: q } : i)));
  }

  remove(productId: string, size: string): void {
    this.update(this.items().filter((i) => !(i.productId === productId && i.size === size)));
  }

  clear(): void {
    this.update([]);
  }

  private update(items: CartItem[]): void {
    this.items.set(items);
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {}
  }

  private load(): CartItem[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}
