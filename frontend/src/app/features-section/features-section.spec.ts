import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { FeaturesSection } from './features-section';

describe('FeaturesSection', () => {
  let fixture: ComponentFixture<FeaturesSection>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeaturesSection],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(FeaturesSection);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
});
