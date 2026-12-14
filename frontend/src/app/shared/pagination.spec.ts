import { TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

describe('Pagination', () => {
  const create = (page: number, totalPages: number) => {
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('total', 25);
    fixture.detectChanges();
    return fixture;
  };

  it('is hidden when there is only one page', () => {
    expect(create(1, 1).nativeElement.querySelector('nav')).toBeNull();
  });

  it('disables Previous on the first page and emits the next page', () => {
    const fixture = create(1, 3);
    const [prev, next] = fixture.nativeElement.querySelectorAll('button');
    expect(prev.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 3');
    let emitted = 0;
    fixture.componentInstance.pageChange.subscribe((p) => (emitted = p));
    next.click();
    expect(emitted).toBe(2);
  });
});
