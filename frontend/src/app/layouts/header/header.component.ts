import { Component, signal, computed, HostListener, inject, output, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { WebSocketService } from '../../core/services/websocket.service';
import { UserRole } from '@port-management/shared';
import { SvgIconComponent } from '../../shared/components/svg-icon/svg-icon.component';
import { NotificationBellComponent } from '../../shared/components/notification-bell/notification-bell.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink, SvgIconComponent, NotificationBellComponent],
  templateUrl: './header.component.html',
  styles: [],
})
export class HeaderComponent implements OnInit, OnDestroy {
  authService = inject(AuthService);
  themeService = inject(ThemeService);
  wsService = inject(WebSocketService);
  private router = inject(Router);

  menuToggle = output<void>();
  dropdownOpen = signal(false);
  nowUtc = signal<string>('');
  nowLocal = signal<string>('');
  private clockTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.updateClock();
    this.clockTimer = setInterval(() => this.updateClock(), 1000);
  }

  ngOnDestroy(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
    }
  }

  private updateClock(): void {
    const now = new Date();
    this.nowUtc.set(
      now.toLocaleTimeString('en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    );
    this.nowLocal.set(
      now.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    );
  }

  // Template constants
  protected readonly HEADER_BG = 'bg-[#0B5E5E]/95 dark:bg-[#0A3F44]/95 backdrop-blur-sm text-[#F4F8F9]';
  protected readonly HEADER_BORDER = 'border-b border-[#0F7C7A]';
  protected readonly TEXT_PRIMARY = 'text-neutral-900 dark:text-neutral-100';
  protected readonly TEXT_SECONDARY = 'text-neutral-500 dark:text-neutral-400';
  protected readonly TEXT_MUTED = 'text-neutral-400 dark:text-neutral-500';
  protected readonly ACCENT = 'text-amber-600 dark:text-amber-400';
  protected readonly ACCENT_BG = 'bg-amber-100 dark:bg-amber-900/40';
  protected readonly ACCENT_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500';
  protected readonly CONTROL_BG = 'bg-neutral-100 dark:bg-neutral-800';
  protected readonly CONTROL_HOVER = 'hover:bg-neutral-200 dark:hover:bg-neutral-700';
  protected readonly DROPDOWN_BG = 'bg-white dark:bg-neutral-900';
  protected readonly DROPDOWN_BORDER = 'border-neutral-200 dark:border-neutral-700';
  protected readonly AVATAR_BG = 'bg-neutral-100 dark:bg-neutral-800';
  protected readonly AVATAR_TEXT = 'text-neutral-700 dark:text-neutral-300';
  protected readonly ROLE_BG = 'bg-neutral-100 dark:bg-neutral-800';
  protected readonly ROLE_TEXT = 'text-neutral-700 dark:text-neutral-300';
  protected readonly LIVE_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
  protected readonly LIVE_DOT_TEXT = 'text-amber-600 dark:text-amber-400';
  protected readonly UNREAD_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
  protected readonly ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
  protected readonly ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';

  // SVG path constants
  protected readonly MENU_ICON_PATH = 'M4 6h16M4 12h16M4 18h16';
  protected readonly LOGO_ICON_PATH = 'M20 6h-3.586a1 1 0 00-.707.293l-6.414 6.414a1 1 0 01-1.414 0l-6.414-6.414A1 1 0 007.414 6H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V8a2 2 0 00-2-2zm0 14H4V8h16v12z';
  protected readonly SUN_ICON_PATH = 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707-.707M6.343 17.657l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z';
  protected readonly MOON_ICON_PATH = 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z';
  protected readonly CHEVRON_DOWN = 'M19 9l-7 7l-7-7';
  protected readonly LOGOUT_ICON_PATH = 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1';

  userInitials = computed(() => {
    const email = this.authService.currentUser()?.email || '';
    return email.substring(0, 2).toUpperCase();
  });

  roleLabel = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === UserRole.PORT_OPS ? 'Port Operations' : 'Shipping Agent';
  });

  headerClasses = computed(() => {
    const base = `${this.HEADER_BG} ${this.HEADER_BORDER}`;
    return base;
  });

  toggleSidebar(): void {
    this.menuToggle.emit();
  }

  toggleDropdown(): void {
    this.dropdownOpen.update((v) => !v);
  }

  logout(): void {
    this.authService.logout();
    this.dropdownOpen.set(false);
  }

  // Close dropdown when clicking outside
  @HostListener('document:click', ['$event'])
  onClickOutside(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.relative') && this.dropdownOpen()) {
      this.dropdownOpen.set(false);
    }
  }
}