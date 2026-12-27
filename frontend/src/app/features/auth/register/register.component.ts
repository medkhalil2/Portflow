import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '@port-management/shared';
import { toast } from 'ngx-sonner';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4 py-12 transition-colors duration-200">
      <div class="w-full max-w-2xl">
        <!-- Logo -->
        <div class="text-center mb-8">
          <a routerLink="/" class="inline-flex items-center gap-3 text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
            <div class="w-11 h-11 rounded-xl bg-[#12263A] dark:bg-[#24405A] border border-[#3E5B73] text-[#F4F8F9] flex items-center justify-center shadow-md">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3a2 2 0 100 4 2 2 0 000-4zm0 4v14m0 0c-4.5 0-8-3.1-8-7h2.5M12 21c4.5 0 8-3.1 8-7h-2.5M7 10h10" />
              </svg>
            </div>
            <span>PortOps</span>
          </a>
          <p class="mt-2 text-sm text-neutral-600 dark:text-neutral-400">Register as a Shipping Line Agent</p>
        </div>

        <!-- Register Form -->
        <div class="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-6 sm:p-8">
          <form [formGroup]="registerForm" (ngSubmit)="onSubmit()" class="space-y-5">
            <!-- Role Selection (hidden, always SHIPPING_AGENT for self-registration) -->
            <input type="hidden" formControlName="role" value="SHIPPING_AGENT" />

            <!-- Account Info Section -->
            <fieldset class="border border-neutral-200 dark:border-neutral-700 rounded-lg p-4">
              <legend class="text-sm font-medium text-neutral-900 dark:text-neutral-100 px-2">Account Information</legend>
              <div class="mt-4 space-y-4">
                <div>
                  <label for="email" class="label">Email address</label>
                  <input
                    type="email"
                    id="email"
                    formControlName="email"
                    class="input"
                    placeholder="agent@yourcompany.com"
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

                <div>
                  <label for="password" class="label">Password</label>
                  <div class="relative">
                    <input
                      [type]="showPassword() ? 'text' : 'password'"
                      id="password"
                      formControlName="password"
                      class="input pr-12"
                      placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                      [class.input-error]="password.invalid && (password.dirty || password.touched)"
                      autocomplete="new-password"
                    />
                    <button
                      type="button"
                      (click)="showPassword.set(!showPassword())"
                      class="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                      aria-label="Toggle password visibility"
                    >
                      @if (showPassword()) {
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                        </svg>
                      } @else {
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                  <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">At least 8 characters</p>
                </div>

                <div>
                  <label for="confirmPassword" class="label">Confirm password</label>
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    id="confirmPassword"
                    formControlName="confirmPassword"
                    class="input"
                    placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                    [class.input-error]="confirmPassword.invalid && (confirmPassword.dirty || confirmPassword.touched)"
                    autocomplete="new-password"
                  />
                  @if (confirmPassword.invalid && (confirmPassword.dirty || confirmPassword.touched)) {
                    <p class="error-text">
                      @if (confirmPassword.errors?.['required']) { Please confirm your password }
                      @else if (confirmPassword.errors?.['mismatch']) { Passwords do not match }
                    </p>
                  }
                </div>
              </div>
            </fieldset>

            <!-- Shipping Line Info Section -->
            <fieldset class="border border-neutral-200 dark:border-neutral-700 rounded-lg p-4">
              <legend class="text-sm font-medium text-neutral-900 dark:text-neutral-100 px-2">Shipping Line Information</legend>
              <div class="mt-4 space-y-4">
                <div>
                  <label for="shippingLineName" class="label">Company name</label>
                  <input
                    type="text"
                    id="shippingLineName"
                    formControlName="shippingLineName"
                    class="input"
                    placeholder="Mediterranean Shipping Company"
                    [class.input-error]="shippingLineName.invalid && (shippingLineName.dirty || shippingLineName.touched)"
                  />
                  @if (shippingLineName.invalid && (shippingLineName.dirty || shippingLineName.touched)) {
                    <p class="error-text">Company name is required (2-100 characters)</p>
                  }
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="shippingLineCode" class="label">Company code <span class="text-red-500">*</span></label>
                    <input
                      type="text"
                      id="shippingLineCode"
                      formControlName="shippingLineCode"
                      class="input uppercase"
                      placeholder="MSC"
                      maxlength="10"
                      [class.input-error]="shippingLineCode.invalid && (shippingLineCode.dirty || shippingLineCode.touched)"
                    />
                    @if (shippingLineCode.invalid && (shippingLineCode.dirty || shippingLineCode.touched)) {
                      <p class="error-text">
                        @if (shippingLineCode.errors?.['required']) { Code is required }
                        @else if (shippingLineCode.errors?.['pattern']) { 2-10 uppercase alphanumeric characters }
                        @else if (shippingLineCode.errors?.['minlength']) { Minimum 2 characters }
                      </p>
                    }
                    <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">2-10 uppercase letters/numbers (e.g., MSC, MAEU)</p>
                  </div>

                  <div>
                    <label for="shippingLineContactEmail" class="label">Contact email</label>
                    <input
                      type="email"
                      id="shippingLineContactEmail"
                      formControlName="shippingLineContactEmail"
                      class="input"
                      placeholder="operations@yourcompany.com"
                      [class.input-error]="shippingLineContactEmail.invalid && (shippingLineContactEmail.dirty || shippingLineContactEmail.touched)"
                    />
                    @if (shippingLineContactEmail.invalid && (shippingLineContactEmail.dirty || shippingLineContactEmail.touched)) {
                      <p class="error-text">Valid contact email is required</p>
                    }
                  </div>
                </div>
              </div>
            </fieldset>

            <!-- Error message -->
            @if (errorMessage()) {
              <div class="p-3 rounded border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30">
                <p class="text-sm text-red-700 dark:text-red-300">{{ errorMessage() }}</p>
              </div>
            }

            <!-- Submit -->
            <button
              type="submit"
              [disabled]="registerForm.invalid || isLoading()"
              class="btn-primary w-full"
            >
              @if (isLoading()) {
                <span class="flex items-center justify-center gap-2">
                  <svg class="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Creating account...
                </span>
              } @else {
                Create account
              }
            </button>
          </form>
        </div>

        <!-- Login link -->
        <p class="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Already have an account?
          <a routerLink="/login" class="text-primary-600 dark:text-primary-400 font-semibold hover:underline ml-1">
            Sign in
          </a>
        </p>
      </div>
    </div>
  `,
  styles: [],
})
export class RegisterComponent {
  authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  isLoading = signal(false);
  showPassword = signal(false);
  errorMessage = signal<string | null>(null);

  registerForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required]],
    role: [UserRole.SHIPPING_AGENT, [Validators.required]],
    shippingLineName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    shippingLineCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(10), Validators.pattern(/^[A-Z0-9]+$/)]],
    shippingLineContactEmail: ['', [Validators.required, Validators.email]],
  }, { validators: this.passwordMatchValidator });

  get email() { return this.registerForm.get('email')!; }
  get password() { return this.registerForm.get('password')!; }
  get confirmPassword() { return this.registerForm.get('confirmPassword')!; }
  get shippingLineName() { return this.registerForm.get('shippingLineName')!; }
  get shippingLineCode() { return this.registerForm.get('shippingLineCode')!; }
  get shippingLineContactEmail() { return this.registerForm.get('shippingLineContactEmail')!; }

  passwordMatchValidator(form: FormGroup) {
    const password = form.get('password');
    const confirmPassword = form.get('confirmPassword');
    if (password && confirmPassword && password.value !== confirmPassword.value) {
      confirmPassword.setErrors({ mismatch: true });
      return { mismatch: true };
    }
    return null;
  }

  async onSubmit(): Promise<void> {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const formValue = this.registerForm.value;
      await firstValueFrom(this.authService.register({
        email: formValue.email.trim().toLowerCase(),
        password: formValue.password,
        role: formValue.role,
        shippingLineName: formValue.shippingLineName.trim(),
        shippingLineCode: formValue.shippingLineCode.trim().toUpperCase(),
        shippingLineContactEmail: formValue.shippingLineContactEmail.trim().toLowerCase(),
      }));

      toast.success('Account created successfully!');
      this.router.navigateByUrl('/dashboard');
    } catch (error: any) {
      const msg =
        error?.status === 0
          ? 'Cannot reach the server. Please verify the backend is running.'
          : error?.error?.error || 'Registration failed. Please try again.';
      this.errorMessage.set(msg);
      toast.error(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}