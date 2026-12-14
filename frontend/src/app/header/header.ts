import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../services/auth.service';
import { CartService } from '../services/cart.service';
import { NotificationService } from '../services/notification.service';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, DatePipe],
  templateUrl: './header.html',
  styleUrl: './header.css'
})
export class Header {
  auth = inject(AuthService);
  cart = inject(CartService);
  notifications = inject(NotificationService);
  private router = inject(Router);
  title = 'Tailor & Co';

  menuOpen = signal(false);
  panelOpen = signal(false);
  lastAnnouncement = signal('');

  constructor() {
    this.notifications.incoming.pipe(takeUntilDestroyed()).subscribe((n) => this.lastAnnouncement.set(n.message));
  }

  togglePanel(event: Event): void {
    event.stopPropagation();
    this.panelOpen.update((open) => !open);
  }

  // close the mobile menu after a link is chosen
  closeOnLink(event: Event): void {
    if ((event.target as HTMLElement).closest('a')) this.menuOpen.set(false);
  }

  logout(): void {
    this.panelOpen.set(false);
    this.auth.logout().subscribe(() => this.router.navigate(['/']));
  }
}
