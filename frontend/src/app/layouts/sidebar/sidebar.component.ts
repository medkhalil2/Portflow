import { Component, signal, computed, inject, model } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '@port-management/shared';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  roles?: UserRole[];
  badge?: string;
}

const NAV_BG = 'bg-[#0B5E5E] dark:bg-[#0A3F44]';
const NAV_BORDER = 'border-r border-[#0F7C7A]';
const NAV_ITEM_BG = 'bg-transparent';
const NAV_ITEM_HOVER = 'hover:bg-[#0F7C7A]/70 hover:text-[#F4F8F9]';
const NAV_ITEM_ACTIVE = 'bg-[#0F7C7A] border-l-2 border-[#F3EAD8]';
const NAV_ITEM_TEXT = 'text-[#C5D3DD]';
const NAV_ITEM_TEXT_ACTIVE = 'text-[#F4F8F9]';
const NAV_ITEM_ICON = 'text-[#9FB3C4]';
const NAV_ITEM_ICON_ACTIVE = 'text-[#F4F8F9]';
const BADGE_BG = 'bg-[#3E5B73]';
const BADGE_TEXT = 'text-[#F4F8F9]';
const COLLAPSED_TOGGLE_BG = 'bg-white dark:bg-neutral-900';
const COLLAPSED_TOGGLE_BORDER = 'border-neutral-200 dark:border-neutral-700';
const COLLAPSED_TOGGLE_SHADOW = 'shadow-lg';
const ICON_SIZE = 'w-5 h-5';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    @if (!collapsed()) {
      <!-- Full sidebar -->
      <aside
        class="fixed lg:sticky top-14 left-0 z-30 w-64 h-[calc(100vh-3.5rem)] transition-transform lg:transition-all duration-200 ease-out"
        [class]="NAV_BG + ' ' + NAV_BORDER"
        [class.-translate-x-full]="!sidebarOpen()"
        [class.lg:translate-x-0]="true"
      >
        <div class="flex flex-col h-full">
          <!-- Navigation -->
          <div class="px-4 pt-4 pb-1.5">
            <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-[#9FB3C4]">Dispatch Matrix</span>
          </div>
          <nav class="flex-1 px-2.5 py-1.5 space-y-1 overflow-y-auto" [class]="NAV_ITEM_BG">
            @for (item of visibleNavItems(); track item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive
                [routerLinkActiveOptions]="{ exact: false }"
                class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors duration-100 group"
                [class]="NAV_ITEM_TEXT + ' ' + NAV_ITEM_ICON + ' ' + NAV_ITEM_HOVER"
                [routerLinkActive]="NAV_ITEM_ACTIVE + ' ' + NAV_ITEM_TEXT_ACTIVE + ' ' + NAV_ITEM_ICON_ACTIVE"
                [title]="item.label"
              >
                <span class="w-4 h-4 flex-shrink-0" [innerHTML]="item.icon"></span>
                <span class="font-medium truncate">{{ item.label }}</span>
                @if (item.badge) {
                  <span class="ml-auto px-2 py-0.5 text-[10px] font-mono font-medium rounded-full" [class]="BADGE_BG + ' ' + BADGE_TEXT">
                    {{ item.badge }}
                  </span>
                }
              </a>
            }
          </nav>

          <!-- Telemetry Feed Footer -->
          <div class="mx-2.5 mb-3 p-3 rounded-lg bg-[#0B1A28] border border-[#24405A]">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[10px] font-mono uppercase tracking-wider text-[#9FB3C4]">Telemetry Feed</span>
              <span class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-400">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                ONLINE
              </span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-[#C5D3DD]">
              <span>TOS Engine</span>
              <span class="font-mono font-semibold text-[#F4F8F9]">v4.2</span>
            </div>
          </div>
        </div>
      </aside>

      <!-- Overlay for mobile -->
      @if (sidebarOpen() && !collapsed()) {
        <div
          class="fixed inset-0 z-20 bg-black/30 lg:hidden transition-opacity duration-200"
          (click)="sidebarOpen.set(false)"
          aria-hidden="true"
        ></div>
      }
    } @else {
      <!-- Collapsed sidebar (icons only) -->
      <aside class="fixed lg:sticky top-14 left-0 z-30 w-16 h-[calc(100vh-3.5rem)] transition-all duration-200 ease-out hidden lg:block" [class]="NAV_BG + ' ' + NAV_BORDER">
        <div class="flex flex-col h-full">
          <nav class="flex-1 px-1.5 py-3 space-y-1 overflow-y-auto">
            @for (item of visibleNavItems(); track item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive
                [routerLinkActiveOptions]="{ exact: false }"
                class="flex flex-col items-center gap-1 px-2 py-2.5 rounded-lg transition-colors duration-100 group"
                [class]="NAV_ITEM_TEXT + ' ' + NAV_ITEM_ICON"
                [routerLinkActive]="NAV_ITEM_ACTIVE + ' ' + NAV_ITEM_TEXT_ACTIVE + ' ' + NAV_ITEM_ICON_ACTIVE"
                [title]="item.label"
              >
                <span class="w-5 h-5 flex-shrink-0" [innerHTML]="item.icon"></span>
                <span class="text-[10px] font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">{{ item.label }}</span>
              </a>
            }
          </nav>

          <div class="p-1.5 border-t border-neutral-200 dark:border-neutral-800">
            <button
              (click)="collapsed.set(false)"
              class="w-full flex items-center justify-center p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors duration-100"
              title="Expand sidebar"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 5l7 7-7 7M5 12l7-7 7 7" />
              </svg>
            </button>
          </div>
        </div>
      </aside>
    }

    <!-- Toggle button (only on desktop when not collapsed) -->
    @if (!collapsed()) {
      <button
        (click)="collapsed.set(true)"
        class="fixed lg:block bottom-4 left-64 z-40 w-8 h-8 -translate-x-1/2 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all duration-200"
        title="Collapse sidebar"
        aria-label="Collapse sidebar"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
        </svg>
      </button>
    } @else {
      <button
        (click)="collapsed.set(false)"
        class="fixed lg:block bottom-4 left-16 z-40 w-8 h-8 translate-x-1/2 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all duration-200"
        title="Expand sidebar"
        aria-label="Expand sidebar"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 5l7 7-7 7M5 12l7-7 7 7" />
        </svg>
      </button>
    }
  `,
  styles: [],
})
export class SidebarComponent {
  authService = inject(AuthService);
  private router = inject(Router);

  sidebarOpen = model(false);
  collapsed = signal(false);

  readonly NAV_BG = 'bg-[#0B5E5E] dark:bg-[#0A3F44]';
  readonly NAV_BORDER = 'border-r border-[#0F7C7A]';
  readonly NAV_ITEM_BG = 'bg-transparent';
  readonly NAV_ITEM_HOVER = 'hover:bg-[#0F7C7A]/70 hover:text-[#F4F8F9]';
  readonly NAV_ITEM_ACTIVE = 'bg-[#0F7C7A] border-l-2 border-[#F3EAD8]';
  readonly NAV_ITEM_TEXT = 'text-[#C5D3DD]';
  readonly NAV_ITEM_TEXT_ACTIVE = 'text-[#F4F8F9]';
  readonly NAV_ITEM_ICON = 'text-[#9FB3C4]';
  readonly NAV_ITEM_ICON_ACTIVE = 'text-[#F4F8F9]';
  readonly BADGE_BG = 'bg-[#3E5B73]';
  readonly BADGE_TEXT = 'text-[#F4F8F9]';
  readonly COLLAPSED_TOGGLE_BG = 'bg-white dark:bg-neutral-900';
  readonly COLLAPSED_TOGGLE_BORDER = 'border-neutral-200 dark:border-neutral-700';
  readonly COLLAPSED_TOGGLE_SHADOW = 'shadow-lg';
  readonly ICON_SIZE = 'w-5 h-5';

  // Navigation items with role-based visibility
  navItems: NavItem[] = [
    {
      label: 'Dashboard',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>`,
      route: '/dashboard',
    },
    {
      label: 'Vessels',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>`,
      route: '/vessels',
      roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT],
    },
    {
      label: 'Berths',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>`,
      route: '/berths',
      roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT],
    },
    {
      label: 'Vessel Calls',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>`,
      route: '/vessel-calls',
      roles: [UserRole.PORT_OPS, UserRole.SHIPPING_AGENT],
    },
    {
      label: 'Berth Schedule',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>`,
      route: '/schedule',
      roles: [UserRole.PORT_OPS],
    },
    {
      label: 'Reports',
      icon: `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>`,
      route: '/reports',
      roles: [UserRole.PORT_OPS],
    },
  ];

  visibleNavItems = computed(() => {
    const user = this.authService.currentUser();
    if (!user) return [];

    return this.navItems.filter((item) => {
      if (!item.roles || item.roles.length === 0) return true;
      return item.roles.includes(user.role);
    });
  });

  // Close sidebar on navigation (mobile)
  constructor() {
    this.router.events.subscribe(() => {
      if (window.innerWidth < 1024) {
        this.sidebarOpen.set(false);
      }
    });
  }
}