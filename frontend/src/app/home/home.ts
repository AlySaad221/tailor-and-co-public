import { Component } from '@angular/core';
import { HeroSection } from '../hero-section/hero-section';
import { FeaturesSection } from '../features-section/features-section';
import { AboutSection } from '../about-section/about-section';
import { Recommendations } from '../recommendations/recommendations';

@Component({
  selector: 'app-home',
  imports: [HeroSection, FeaturesSection, Recommendations, AboutSection],
  template: `
    <app-hero-section />
    <app-features-section />
    <div class="page"><app-recommendations mode="forYou" /></div>
    <app-about-section />
  `
})
export class Home {}
