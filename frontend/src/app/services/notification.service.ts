import { Injectable, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { API_URL, SOCKET_URL } from '../config';
import { AuthService } from './auth.service';
import { Page } from './page';

export interface AppNotification {
  _id: string;
  type: 'order_placed' | 'order_status' | 'low_stock' | 'report_ready';
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

/**
 * Real-time notifications. While a user is logged in, a Socket.IO connection is open
 * (authenticated with the access token); new notifications arrive instantly over it.
 * The list is loaded from the REST API so nothing is lost while offline.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private socket: Socket | null = null;

  readonly items = signal<AppNotification[]>([]);
  readonly unread = signal(0);
  /** emits every notification as it arrives (pages can react, e.g. reload a table) */
  readonly incoming = new Subject<AppNotification>();

  constructor() {
    // connect when someone logs in, disconnect on logout; reconnect with the new token after a refresh
    effect(() => {
      const token = this.auth.accessToken();
      if (token) this.connect(token);
      else this.disconnect();
    });
  }

  load(): void {
    this.http.get<Page<AppNotification> & { unread: number }>(`${API_URL}/notifications`, { params: { limit: 10 } }).subscribe({
      next: (page) => {
        this.items.set(page.data);
        this.unread.set(page.unread);
      },
      error: () => {}
    });
  }

  markAllRead(): void {
    this.http.patch(`${API_URL}/notifications/read-all`, {}).subscribe({
      next: () => {
        this.items.update((list) => list.map((n) => ({ ...n, read: true })));
        this.unread.set(0);
      },
      error: () => {}
    });
  }

  private connect(token: string): void {
    if (this.socket) {
      this.socket.auth = { token };
      return;
    }
    this.load();
    this.socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
    this.socket.on('notification', (n: AppNotification) => {
      this.items.update((list) => [n, ...list].slice(0, 10));
      this.unread.update((c) => c + 1);
      this.incoming.next(n);
    });
  }

  private disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.items.set([]);
    this.unread.set(0);
  }
}
