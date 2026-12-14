import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Product, ProductService, categoryName } from '../services/product.service';
import { Category, CategoryService } from '../services/category.service';
import { Page } from '../services/page';
import { Pagination } from '../shared/pagination';

const PAGE_SIZE = 8;
const emptyPage = (): Page<Product> => ({ data: [], page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });

@Component({
  selector: 'app-product-list',
  templateUrl: './product-list.html',
  styleUrls: ['./product-list.css'],
  imports: [CurrencyPipe, FormsModule, RouterLink, Pagination]
})
export class ProductListComponent implements OnInit {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  private load$ = new Subject<number>();

  readonly categoryName = categoryName;
  categories = signal<Category[]>([]);
  filters = { search: '', category: '', sort: 'newest', minPrice: null as number | null, maxPrice: null as number | null, inStock: false };

  result = signal<Page<Product>>(emptyPage());
  loading = signal(true);
  errorMessage = signal('');

  constructor() {
    // every filter change or page change asks the server for one page (debounced while typing)
    this.load$
      .pipe(
        debounceTime(250),
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set('');
        }),
        switchMap((page) =>
          this.productService
            .getProducts({ ...this.filters, inStock: this.filters.inStock || undefined, page, limit: PAGE_SIZE })
            .pipe(
              catchError(() => {
                this.errorMessage.set('Failed to load products. Please try again.');
                return of(emptyPage());
              })
            )
        ),
        takeUntilDestroyed()
      )
      .subscribe((page) => {
        this.result.set(page);
        this.loading.set(false);
      });
  }

  ngOnInit(): void {
    this.categoryService.list().subscribe({ next: (c) => this.categories.set(c), error: () => {} });
    this.load$.next(1);
  }

  onFilterChange(): void {
    this.load$.next(1); // new filters start again at page 1
  }

  goTo(page: number): void {
    this.load$.next(page);
    window.scrollTo({ top: 0 });
  }

  reset(): void {
    this.filters = { search: '', category: '', sort: 'newest', minPrice: null, maxPrice: null, inStock: false };
    this.load$.next(1);
  }
}
