import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Product, ProductService } from '../services/product.service';

@Component({
  selector: 'app-features-section',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './features-section.html',
  styleUrl: './features-section.css'
})
export class FeaturesSection implements OnInit {
  private productService = inject(ProductService);

  products = signal<Product[]>([]);
  errorMessage = signal('');

  ngOnInit(): void {
    this.productService.getProducts({ limit: 3 }).subscribe({
      next: (page) => this.products.set(page.data),
      error: () => this.errorMessage.set('Could not load featured products right now.')
    });
  }
}
