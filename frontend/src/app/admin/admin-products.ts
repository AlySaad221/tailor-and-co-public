import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Product, ProductInput, ProductService, SIZES, categoryName } from '../services/product.service';
import { Category, CategoryService } from '../services/category.service';
import { AuthService } from '../services/auth.service';
import { Page } from '../services/page';
import { Pagination } from '../shared/pagination';

interface ProductForm extends ProductInput {
  _id: string;
}

const blankForm = (category = ''): ProductForm => ({
  _id: '', name: '', description: '', price: 0, category, stock: 10, imageUrl: '', sizes: [...SIZES]
});

@Component({
  selector: 'app-admin-products',
  imports: [CurrencyPipe, FormsModule, Pagination],
  styles: `
    .form { border: 1px solid #ddd; border-radius: 5px; padding: 20px; margin-bottom: 30px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 20px; }
    .sizes { display: flex; gap: 16px; border: none; padding: 0; margin: 0; }
    .sizes legend { font-weight: 600; margin-bottom: 6px; padding: 0; }
    .sizes label { font-weight: normal; display: flex; align-items: center; gap: 4px; }
    .sizes input { width: auto; }
    .image-row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
    .image-row input[type=text] { flex: 1 1 260px; }
    .preview { width: 60px; height: 76px; object-fit: cover; border-radius: 4px; border: 1px solid #ddd; }
    .actions { display: flex; gap: 10px; }
    .thumb { width: 44px; height: 56px; object-fit: cover; border-radius: 4px; }
    td .btn { margin: 2px 6px 2px 0; }
    .low { color: var(--danger); font-weight: bold; }
    .new-category { display: flex; gap: 8px; margin-top: 8px; }
    .new-category input { flex: 1; }
    @media (max-width: 768px) { .grid { grid-template-columns: 1fr; } }
  `,
  template: `
    <form class="form" (ngSubmit)="save(productForm)" #productForm="ngForm" novalidate>
      <h3>{{ form._id ? 'Edit product' : 'Add product' }}</h3>
      <div class="grid">
        <div class="field">
          <label for="name">Name</label>
          <input id="name" name="name" [(ngModel)]="form.name" #name="ngModel" required maxlength="100" aria-describedby="name-error">
          @if (name.invalid && (name.touched || name.dirty)) { <p id="name-error" class="field-error">Name is required.</p> }
        </div>
        <div class="field">
          <label for="category">Category</label>
          <select id="category" name="category" [(ngModel)]="form.category" #cat="ngModel" required aria-describedby="category-help">
            <option value="" disabled>{{ categoriesLoading() ? 'Loading categories…' : 'Choose a category' }}</option>
            @for (c of categories(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
          </select>
          @if (cat.invalid && cat.touched) { <p class="field-error">Choose a category.</p> }
          @if (!categoriesLoading() && categories().length === 0) {
            <p id="category-help" class="field-error">No categories yet{{ auth.isAdmin() ? ': add one below.' : '. Ask an admin to add one.' }}</p>
          }
          @if (auth.isAdmin()) {
            <div class="new-category">
              <label for="newCategory" class="visually-hidden">New category name</label>
              <input id="newCategory" name="newCategory" [(ngModel)]="newCategory" placeholder="New category (e.g. Shoes)" maxlength="40">
              <button type="button" class="btn btn-secondary btn-small" (click)="addCategory()" [disabled]="!newCategory.trim()">Add category</button>
            </div>
          }
        </div>
        <div class="field">
          <label for="price">Price ($)</label>
          <input id="price" name="price" type="number" min="0" step="0.01" [(ngModel)]="form.price" #price="ngModel" required aria-describedby="price-error">
          @if (price.invalid && (price.touched || price.dirty)) { <p id="price-error" class="field-error">Price must be 0 or more.</p> }
        </div>
        <div class="field">
          <label for="stock">Stock</label>
          <input id="stock" name="stock" type="number" min="0" step="1" [(ngModel)]="form.stock" #stock="ngModel" required aria-describedby="stock-error">
          @if (stock.invalid && (stock.touched || stock.dirty)) { <p id="stock-error" class="field-error">Stock must be a whole number, 0 or more.</p> }
        </div>
      </div>
      <div class="field">
        <label for="imageUrl">Image (upload to the cloud, or paste a link)</label>
        <div class="image-row">
          <input id="imageUrl" name="imageUrl" type="text" [(ngModel)]="form.imageUrl" placeholder="https://… or /images/…">
          <label class="btn btn-secondary btn-small" for="imageFile">{{ uploading() ? 'Uploading…' : 'Upload image' }}</label>
          <input id="imageFile" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" (change)="upload($event)" [disabled]="uploading()">
          @if (form.imageUrl) { <img class="preview" [src]="form.imageUrl" alt="Image preview"> }
        </div>
      </div>
      <div class="field">
        <label for="description">Description</label>
        <textarea id="description" name="description" rows="2" maxlength="1000" [(ngModel)]="form.description"></textarea>
      </div>
      <fieldset class="field sizes">
        <legend>Sizes</legend>
        @for (s of sizeOptions; track s) {
          <label><input type="checkbox" [checked]="form.sizes.includes(s)" (change)="toggleSize(s, $any($event.target).checked)"> {{ s }}</label>
        }
      </fieldset>
      @if (form.sizes.length === 0) { <p class="field-error">Choose at least one size.</p> }
      <div class="actions">
        <button type="submit" class="btn" [disabled]="productForm.invalid || form.sizes.length === 0 || saving()">{{ form._id ? 'Save changes' : 'Add product' }}</button>
        @if (form._id) { <button type="button" class="btn btn-secondary" (click)="cancelEdit(productForm)">Cancel</button> }
      </div>
      <div aria-live="polite">
        @if (message()) { <p class="success-message">{{ message() }}</p> }
        @if (errorMessage()) { <p class="error-message" role="alert">{{ errorMessage() }}</p> }
      </div>
    </form>

    <div class="toolbar" role="search">
      <div class="field">
        <label for="p-search">Search</label>
        <input id="p-search" type="search" [(ngModel)]="search" (ngModelChange)="load(1)" name="psearch">
      </div>
      <div class="field">
        <label for="p-cat">Category</label>
        <select id="p-cat" [(ngModel)]="filterCategory" (ngModelChange)="load(1)" name="pcat">
          <option value="">All</option>
          @for (c of categories(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
        </select>
      </div>
    </div>

    <div class="table-wrap">
      <table class="table">
        <caption class="visually-hidden">Products</caption>
        <thead><tr><th scope="col"><span class="visually-hidden">Image</span></th><th scope="col">Name</th><th scope="col">Category</th><th scope="col">Price</th><th scope="col">Stock</th><th scope="col">Sizes</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
        <tbody>
          @for (p of page().data; track p._id) {
            <tr>
              <td><img class="thumb" [src]="p.imageUrl" alt=""></td>
              <td>{{ p.name }}</td>
              <td>{{ categoryName(p) }}</td>
              <td>{{ p.price | currency }}</td>
              <td [class.low]="p.stock <= 5">{{ p.stock }}</td>
              <td>{{ p.sizes.join(', ') }}</td>
              <td>
                <button type="button" class="btn btn-secondary btn-small" (click)="edit(p)" [attr.aria-label]="'Edit ' + p.name">Edit</button>
                @if (auth.isAdmin()) {
                  <button type="button" class="btn btn-danger btn-small" (click)="remove(p)" [attr.aria-label]="'Delete ' + p.name">Delete</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <app-pagination [page]="page().page" [totalPages]="page().totalPages" [total]="page().total" label="products" (pageChange)="load($event)" />
  `
})
export class AdminProducts implements OnInit {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  auth = inject(AuthService);

  readonly sizeOptions = SIZES;
  readonly categoryName = categoryName;

  categories = signal<Category[]>([]);
  categoriesLoading = signal(true);
  newCategory = '';
  page = signal<Page<Product>>({ data: [], page: 1, limit: 10, total: 0, totalPages: 1 });
  search = '';
  filterCategory = '';
  form: ProductForm = blankForm();
  saving = signal(false);
  uploading = signal(false);
  message = signal('');
  errorMessage = signal('');

  ngOnInit(): void {
    this.loadCategories();
    this.load(1);
  }

  loadCategories(select?: string): void {
    this.categoriesLoading.set(true);
    this.categoryService.list().subscribe({
      next: (c) => {
        this.categories.set(c);
        this.categoriesLoading.set(false);
        if (select) this.form.category = select;
        else if (!this.form.category && c.length) this.form.category = c[0]._id;
      },
      error: () => {
        this.categoriesLoading.set(false);
        this.errorMessage.set('Could not load categories. Is the backend running?');
      }
    });
  }

  addCategory(): void {
    const name = this.newCategory.trim();
    if (!name) return;
    this.errorMessage.set('');
    this.categoryService.create(name).subscribe({
      next: (c) => {
        this.newCategory = '';
        this.message.set(`Category "${c.name}" added.`);
        this.loadCategories(c._id);
      },
      error: (error) => this.errorMessage.set(error.error?.error ?? 'Could not add the category.')
    });
  }

  load(page = this.page().page): void {
    this.productService
      .getProducts({ sort: 'newest', page, limit: 10, search: this.search, category: this.filterCategory })
      .subscribe({
        next: (result) => this.page.set(result),
        error: () => this.errorMessage.set('Could not load products.')
      });
  }

  toggleSize(size: string, checked: boolean): void {
    this.form.sizes = checked ? [...this.form.sizes, size] : this.form.sizes.filter((s) => s !== size);
  }

  upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.errorMessage.set('Images must be 2 MB or smaller.');
      return;
    }
    this.uploading.set(true);
    this.errorMessage.set('');
    this.productService.uploadImage(file).subscribe({
      next: ({ url }) => {
        this.form.imageUrl = url;
        this.uploading.set(false);
        input.value = '';
      },
      error: (error) => {
        this.errorMessage.set(error.error?.error ?? 'Upload failed.');
        this.uploading.set(false);
      }
    });
  }

  edit(p: Product): void {
    this.form = {
      _id: p._id, name: p.name, description: p.description ?? '', price: p.price,
      category: typeof p.category === 'string' ? p.category : p.category._id,
      stock: p.stock, imageUrl: p.imageUrl ?? '', sizes: [...p.sizes]
    };
    this.message.set('');
    this.errorMessage.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => document.getElementById('name')?.focus());
  }

  cancelEdit(f: NgForm): void {
    this.form = blankForm(this.categories()[0]?._id);
    f.resetForm(this.form);
  }

  save(f: NgForm): void {
    if (f.invalid) return;
    const { _id, ...payload } = this.form;
    this.saving.set(true);
    this.message.set('');
    this.errorMessage.set('');
    const request = _id ? this.productService.updateProduct(_id, payload) : this.productService.createProduct(payload);
    request.subscribe({
      next: () => {
        this.message.set(_id ? 'Product updated.' : 'Product added.');
        this.form = blankForm(this.categories()[0]?._id);
        f.resetForm(this.form);
        this.saving.set(false);
        this.load(_id ? undefined : 1);
      },
      error: (error) => {
        const details = error.error?.details ? ` (${Object.values(error.error.details).join(', ')})` : '';
        this.errorMessage.set((error.error?.error ?? 'Could not save the product.') + details);
        this.saving.set(false);
      }
    });
  }

  remove(p: Product): void {
    if (!confirm(`Delete "${p.name}"?`)) return;
    this.errorMessage.set('');
    this.productService.deleteProduct(p._id).subscribe({
      next: () => {
        this.message.set('Product deleted.');
        this.load();
      },
      error: (error) => this.errorMessage.set(error.error?.error ?? 'Could not delete the product.')
    });
  }
}
