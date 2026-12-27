import { Injectable, signal, computed, effect } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  isDark = signal(false);

  constructor() {
    this.initializeTheme();
  }

  private initializeTheme(): void {
    // Check localStorage first
    const stored = localStorage.getItem('theme');
    if (stored) {
      this.isDark.set(stored === 'dark');
    } else {
      // Check system preference
      this.isDark.set(window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
  }

  toggleTheme(): void {
    this.isDark.update((v) => !v);
  }

  setTheme(dark: boolean): void {
    this.isDark.set(dark);
  }

  // Apply theme to document
  applyTheme(): void {
    if (this.isDark()) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', this.isDark() ? 'dark' : 'light');
  }
}