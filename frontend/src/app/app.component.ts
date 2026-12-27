import { Component, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NgxSonnerToaster } from 'ngx-sonner';
import { HeaderComponent } from './layouts/header/header.component';
import { SidebarComponent } from './layouts/sidebar/sidebar.component';
import { ThemeService } from './core/services/theme.service';
import { AuthService } from './core/services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NgxSonnerToaster, HeaderComponent, SidebarComponent],
  template: `
    <div class="min-h-screen bg-[#F4F8F9] dark:bg-[#0B1A28] transition-colors duration-200">
      @if (authService.isAuthenticated()) {
        <!-- Skip link: the sidebar has ~10 nav items plus a header, so without
             this a keyboard user tabs through the whole chrome on every page
             before reaching the content. Visible only while focused. -->
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[1000] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-neutral-900 focus:text-white focus:shadow-lg dark:focus:bg-neutral-100 dark:focus:text-neutral-900"
        >
          Skip to main content
        </a>
        <app-header (menuToggle)="sidebarOpen.set(!sidebarOpen())" />
        <div class="flex pt-14 min-h-screen">
          <app-sidebar [(sidebarOpen)]="sidebarOpen" />
          <!-- tabindex="-1" makes the skip target focusable programmatically. -->
          <main id="main-content" tabindex="-1" class="flex-1 min-w-0 focus:outline-none">
            <router-outlet />
          </main>
        </div>
      } @else {
        <main id="main-content" tabindex="-1" class="min-h-screen focus:outline-none">
          <router-outlet />
        </main>
      }
      <ngx-sonner-toaster position="top-right" />
    </div>
  `,
  styles: [],
})
export class AppComponent {
  title = 'Port Management System';
  themeService = inject(ThemeService);
  authService = inject(AuthService);
  sidebarOpen = signal(false);

  constructor() {
    effect(() => {
      this.themeService.applyTheme();
    });
  }
}
