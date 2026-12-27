import { Component, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { toast } from 'ngx-sonner';

interface DemoAccount {
  label: string;
  role: string;
  email: string;
  password: string;
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="min-h-screen flex flex-col justify-center bg-neutral-50 dark:bg-neutral-950 px-4 py-10 relative overflow-hidden transition-colors duration-200">
      <!-- Subtle maritime background accents -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div class="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-primary-500/10 dark:bg-primary-500/10 blur-3xl"></div>
        <div class="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-secondary-500/10 dark:bg-secondary-500/10 blur-3xl"></div>
      </div>

      <!-- Theme toggle in corner -->
      <button
        type="button"
        (click)="themeService.toggleTheme(); themeService.applyTheme()"
        class="fixed top-4 right-4 z-20 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-sm text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
        aria-label="Toggle dark mode"
        title="Toggle theme"
      >
        @if (themeService.isDark()) {
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707-.707M6.343 17.657l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        } @else {
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        }
      </button>

      <div class="w-full max-w-md mx-auto relative z-10">
        <!-- Brand Header -->
        <div class="text-center mb-7">
          <a routerLink="/" class="inline-flex items-center gap-3 text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
            <div class="w-11 h-11 rounded-xl bg-[#12263A] dark:bg-[#24405A] border border-[#3E5B73] text-[#F4F8F9] flex items-center justify-center shadow-md">
              <!-- Maritime Anchor Icon -->
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3a2 2 0 100 4 2 2 0 000-4zm0 4v14m0 0c-4.5 0-8-3.1-8-7h2.5M12 21c4.5 0 8-3.1 8-7h-2.5M7 10h10" />
              </svg>
            </div>
            <span>PortOps</span>
          </a>
          <p class="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            Maritime Terminal &amp; Berth Management Platform
          </p>
        </div>

        <!-- Login Card -->
        <div class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl shadow-neutral-900/5 dark:shadow-black/30 p-6 sm:p-8">
          <div class="mb-6">
            <h1 class="text-xl font-semibold text-neutral-900 dark:text-neutral-50">Sign in to your account</h1>
            <p class="text-sm text-neutral-500 dark:text-neutral-400 mt-1">Enter your credentials to access port operations</p>
          </div>

          <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="space-y-5" novalidate>
            <!-- Email -->
            <div>
              <label for="email" class="label">Email address</label>
              <input
                type="email"
                id="email"
                formControlName="email"
                class="input"
                placeholder="ops&#64;port.com"
                [class.input-error]="email.invalid && (email.dirty || email.touched)"
                autocomplete="email"
              />
              @if (email.invalid && (email.dirty || email.touched)) {
                <p class="error-text">
                  @if (email.errors?.['required']) { Email is required }
                  @else if (email.errors?.['email']) { Enter a valid email address }
                </p>
              }
            </div>

            <!-- Password -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label for="password" class="label mb-0">Password</label>
                <button
                  type="button"
                  (click)="showForgotHelp.set(!showForgotHelp())"
                  class="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline focus:outline-none"
                >
                  Forgot password?
                </button>
              </div>
              <div class="relative">
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  id="password"
                  formControlName="password"
                  class="input pr-11"
                  placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                  [class.input-error]="password.invalid && (password.dirty || password.touched)"
                  autocomplete="current-password"
                />
                <button
                  type="button"
                  (click)="showPassword.set(!showPassword())"
                  class="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                >
                  @if (showPassword()) {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  } @else {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  }
                </button>
              </div>
              @if (password.invalid && (password.dirty || password.touched)) {
                <p class="error-text">
                  @if (password.errors?.['required']) { Password is required }
                  @else if (password.errors?.['minlength']) { Password must be at least 8 characters }
                </p>
              }
            </div>

            <!-- Inline Forgot Password Help -->
            @if (showForgotHelp()) {
              <div class="p-3.5 rounded-xl border border-primary-200 dark:border-primary-800/60 bg-primary-50/70 dark:bg-primary-950/40 text-xs text-primary-900 dark:text-primary-200 space-y-1">
                <p class="font-semibold">Need a password reset?</p>
                <p class="text-primary-700 dark:text-primary-300">
                  Contact your Port Operations Administrator at
                  <span class="font-mono font-medium">ops&#64;port.com</span>
                  or use one of the demo accounts below to test the platform.
                </p>
              </div>
            }

            <!-- Remember me -->
            <div class="flex items-center justify-between">
              <label class="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  formControlName="rememberMe"
                  class="w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 text-primary-600 focus:ring-primary-500"
                />
                <span class="text-sm text-neutral-700 dark:text-neutral-300">Keep me signed in</span>
              </label>
            </div>

            <!-- Error message -->
            @if (errorMessage()) {
              <div role="alert" class="p-3.5 rounded-xl border border-danger-200 dark:border-danger-800/70 bg-danger-50 dark:bg-danger-950/40 flex items-start gap-2.5">
                <svg class="w-4 h-4 text-danger-600 dark:text-danger-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p class="text-sm text-danger-700 dark:text-danger-300">{{ errorMessage() }}</p>
              </div>
            }

            <!-- Submit -->
            <button
              type="submit"
              [disabled]="isLoading()"
              class="btn btn-primary w-full py-2.5 text-sm font-semibold shadow-sm"
            >
              @if (isLoading()) {
                <span class="flex items-center justify-center gap-2">
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Signing in...
                </span>
              } @else {
                Sign in
              }
            </button>
          </form>

          <!-- One-Click Demo Credentials -->
          <div class="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800">
            <div class="flex items-center justify-between mb-2.5">
              <p class="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Quick Demo Access</p>
              <span class="text-[11px] text-neutral-400 dark:text-neutral-500">Click to auto-fill</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              @for (demo of demoAccounts; track demo.email) {
                <button
                  type="button"
                  (click)="fillDemoCredentials(demo)"
                  class="text-left p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 hover:border-primary-400 dark:hover:border-primary-600 hover:bg-primary-50/50 dark:hover:bg-primary-950/30 transition-all group"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-primary-700 dark:group-hover:text-primary-300">{{ demo.label }}</span>
                    <span class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-neutral-200/80 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300">{{ demo.role }}</span>
                  </div>
                  <p class="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-1 truncate">{{ demo.email }}</p>
                </button>
              }
            </div>
          </div>
        </div>

        <!-- Register link -->
        <p class="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Don't have an account?
          <a routerLink="/register" class="text-primary-600 dark:text-primary-400 font-semibold hover:underline ml-1">
            Register as Shipping Agent
          </a>
        </p>
      </div>
    </div>
  `,
  styles: [],
})
export class LoginComponent implements OnInit {
  authService = inject(AuthService);
  themeService = inject(ThemeService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  isLoading = signal(false);
  showPassword = signal(false);
  showForgotHelp = signal(false);
  errorMessage = signal<string | null>(null);

  readonly demoAccounts: DemoAccount[] = [
    { label: 'Port Operations', role: 'PORT_OPS', email: 'ops@port.com', password: 'password123' },
    { label: 'MSC Agent', role: 'AGENT', email: 'agent@msc.com', password: 'password123' },
  ];

  loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    rememberMe: [true],
  });

  get email() { return this.loginForm.get('email')!; }
  get password() { return this.loginForm.get('password')!; }

  ngOnInit(): void {
    const rememberedEmail = localStorage.getItem('rememberedEmail');
    if (rememberedEmail) {
      this.loginForm.patchValue({ email: rememberedEmail, rememberMe: true });
    }
  }

  fillDemoCredentials(demo: DemoAccount): void {
    this.loginForm.patchValue({
      email: demo.email,
      password: demo.password,
    });
    this.errorMessage.set(null);
    toast.info(`Filled ${demo.label} credentials`);
  }

  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const { email, password, rememberMe } = this.loginForm.value;
      await firstValueFrom(this.authService.login({ email, password }, !!rememberMe));
      toast.success('Welcome back to PortOps!');

      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
      this.router.navigateByUrl(returnUrl);
    } catch (error: any) {
      const msg =
        error?.status === 0
          ? 'Cannot reach the server. Please verify the backend is running.'
          : error?.error?.error || 'Invalid email or password. Please try again.';
      this.errorMessage.set(msg);
      toast.error(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}
