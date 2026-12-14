import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SignupComponent } from './signup';

describe('SignupComponent (real-time validation)', () => {
  const type = async (fixture: any, id: string, value: string) => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
  );

  it('shows errors while typing and keeps submit disabled until the form is valid', async () => {
    const fixture = TestBed.createComponent(SignupComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const submit: HTMLButtonElement = fixture.nativeElement.querySelector('button[type=submit]');

    await type(fixture, 'email', 'not-an-email');
    expect(fixture.nativeElement.textContent).toContain('Enter a valid email address.');

    await type(fixture, 'name', 'Mona');
    await type(fixture, 'email', 'mona@example.com');
    await type(fixture, 'password', 'short');
    expect(fixture.nativeElement.textContent).not.toContain('Enter a valid email address.');
    expect(fixture.nativeElement.querySelectorAll('.rules li.ok').length).toBe(1); // only "contains a letter"
    expect(submit.disabled).toBeTrue();

    await type(fixture, 'password', 'longer123');
    expect(fixture.nativeElement.querySelectorAll('.rules li.ok').length).toBe(3);
    expect(submit.disabled).toBeFalse();
  });
});
