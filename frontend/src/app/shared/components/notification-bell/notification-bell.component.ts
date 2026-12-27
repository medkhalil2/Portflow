import { Component, signal, computed, effect, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WebSocketService } from '../../../core/services/websocket.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConflictAlertEvent, CallUpdatedEvent } from '@port-management/shared';

interface Notification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
}

const CARD_BG = 'bg-white dark:bg-neutral-900';
const CARD_BORDER = 'border-neutral-200 dark:border-neutral-700';
const TEXT_PRIMARY = 'text-neutral-900 dark:text-neutral-100';
const TEXT_SECONDARY = 'text-neutral-500 dark:text-neutral-400';
const TEXT_MUTED = 'text-neutral-400 dark:text-neutral-500';
const ACCENT = 'text-amber-600 dark:text-amber-400';
const ACCENT_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500';
const UNREAD_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
const ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
const ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';

const ICON_PATHS: Record<string, string> = {
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  success: 'M5 13l4 4L19 7',
  warning: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  error: 'M6 18L18 6M6 6l12 12',
};

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative">
      <button
        (click)="toggleDropdown()"
        class="relative p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors duration-100"
        aria-expanded="dropdownOpen()"
        aria-haspopup="true"
        aria-label="Notifications"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        @if (unreadCount() > 0) {
          <span class="absolute -top-0.5 -right-0.5 w-4 h-4 flex items-center justify-center" [class]="UNREAD_DOT">
            <span class="text-[10px] font-bold text-white">{{ unreadCount() > 9 ? '9+' : unreadCount() }}</span>
          </span>
        }
      </button>

      @if (dropdownOpen()) {
        <div class="fixed right-4 top-14 z-50 w-80 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-lg transition-all duration-100 ease-out">
          <div class="px-3 py-2 border-b border-neutral-200 dark:border-neutral-700 flex items-center justify-between">
            <h3 class="text-sm font-medium text-neutral-900 dark:text-neutral-100">Notifications</h3>
            @if (unreadCount() > 0) {
              <button (click)="markAllRead()" class="text-xs text-amber-600 dark:text-amber-400 hover:underline">
                Mark all read
              </button>
            }
          </div>

          <div class="max-h-96 overflow-y-auto">
            @if (notifications().length === 0) {
              <div class="p-6 text-center text-neutral-500 dark:text-neutral-400 text-sm">
                <svg class="w-10 h-10 mx-auto mb-1.5 text-neutral-300 dark:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <p>No notifications</p>
              </div>
            } @else {
              <div class="divide-y divide-neutral-200 dark:divide-neutral-700">
                @for (notif of notifications(); track notif.id) {
                  <button
                    (click)="handleNotificationClick(notif)"
                    class="w-full p-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors duration-100"
                    [class]="getNotifBgClass(notif)"
                  >
                    <div class="flex items-start gap-2.5">
                      <div class="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" [class]="ICON_BG">
                        <svg class="w-4 h-4" [class]="ICON_TEXT" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                             [attr.d]="ICON_PATHS[notif.type]"></svg>
                      </div>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">{{ notif.title }}</p>
                        <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">{{ notif.message }}</p>
                        <p class="text-[10px] text-neutral-400 dark:text-neutral-500 mt-0.5">{{ formatTime(notif.timestamp) }}</p>
                      </div>
                      @if (!notif.read) {
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0 mt-0.5"></span>
                      }
                    </div>
                  </button>
                }
              </div>
            }
          </div>

          <div class="px-3 py-2 border-t border-neutral-200 dark:border-neutral-700 text-center">
            <a routerLink="/notifications" class="text-sm text-amber-600 dark:text-amber-400 hover:underline">
              View all notifications
            </a>
          </div>
        </div>

        <!-- Backdrop -->
        <div class="fixed inset-0 z-40" (click)="closeDropdown()" aria-hidden="true"></div>
      }
    </div>
  `,
  styles: [],
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  wsService = inject(WebSocketService);
  authService = inject(AuthService);

  dropdownOpen = signal(false);
  notifications = signal<Notification[]>([]);

  unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  readonly CARD_BG = 'bg-white dark:bg-neutral-900';
  readonly CARD_BORDER = 'border-neutral-200 dark:border-neutral-700';
  readonly TEXT_PRIMARY = 'text-neutral-900 dark:text-neutral-100';
  readonly TEXT_SECONDARY = 'text-neutral-500 dark:text-neutral-400';
  readonly TEXT_MUTED = 'text-neutral-400 dark:text-neutral-500';
  readonly ACCENT = 'text-amber-600 dark:text-amber-400';
  readonly ACCENT_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500';
  readonly UNREAD_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
  readonly ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
  readonly ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';
  readonly UNREAD_DOT_CLASS = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
  readonly ICON_PATHS = ICON_PATHS;

  // `addNotification` writes to the `notifications` signal, which Angular
  // forbids inside an effect unless `allowSignalWrites` is set (NG0600).
  constructor() {
    effect(() => {
      const alert = this.wsService.alerts$();
      if (alert) {
        this.addNotification({
          type: 'warning',
          title: 'Berth Conflict',
          message: `Call ${alert.callId.substring(0, 8)} has ${alert.conflictingCallIds.length} conflicting assignment(s)`,
        });
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const update = this.wsService.callUpdates$();
      if (update) {
        const statusLabels: Record<string, string> = {
          CONFIRMED: 'Confirmed',
          BERTHED: 'Berthed',
          DEPARTED: 'Departed',
          CANCELLED: 'Cancelled',
        };
        this.addNotification({
          type: 'info',
          title: statusLabels[update.status] || 'Updated',
          message: `Vessel call ${update.status.toLowerCase()}`,
        });
      }
    }, { allowSignalWrites: true });
  }

  getNotifBgClass(notif: Notification): string {
    if (notif.read) return '';
    switch (notif.type) {
      case 'info': return 'bg-amber-50 dark:bg-amber-900/20';
      case 'success': return 'bg-emerald-50 dark:bg-emerald-900/20';
      case 'warning': return 'bg-amber-50 dark:bg-amber-900/20';
      case 'error': return 'bg-red-50 dark:bg-red-900/20';
      default: return '';
    }
  }

  ngOnInit(): void {
    this.loadStoredNotifications();
  }

  ngOnDestroy(): void {
    // Cleanup if needed
  }

  private loadStoredNotifications(): void {
    try {
      const stored = localStorage.getItem('notifications');
      if (stored) {
        const parsed = JSON.parse(stored);
        this.notifications.set(parsed.map((n: any) => ({ ...n, timestamp: new Date(n.timestamp) })));
      }
    } catch {}
  }

  private saveNotifications(): void {
    localStorage.setItem('notifications', JSON.stringify(this.notifications().slice(0, 50)));
  }

  private addNotification(notif: Omit<Notification, 'id' | 'timestamp' | 'read'>): void {
    const notification: Notification = {
      ...notif,
      id: crypto.randomUUID(),
      timestamp: new Date(),
      read: false,
    };
    this.notifications.update((list) => [notification, ...list.slice(0, 49)]);
    this.saveNotifications();
  }

  toggleDropdown(): void {
    this.dropdownOpen.update((v) => !v);
  }

  closeDropdown(): void {
    this.dropdownOpen.set(false);
  }

  handleNotificationClick(notif: Notification): void {
    if (!notif.read) {
      this.notifications.update((list) =>
        list.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
      );
      this.saveNotifications();
    }
    this.closeDropdown();
  }

  markAllRead(): void {
    this.notifications.update((list) => list.map((n) => ({ ...n, read: true })));
    this.saveNotifications();
  }

  formatTime(date: Date): string {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  }
}