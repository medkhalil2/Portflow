import { Injectable, signal, computed, effect } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, map, catchError, throwError, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, UserRole, AuthResponse, AuthLoginRequest, AuthRegisterRequest } from '@port-management/shared';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly API_URL = environment.apiUrl;

  // Signals for reactive state
  currentUser = signal<User | null>(null);
  accessToken = signal<string | null>(null);
  isLoading = signal(false);
  isAuthenticated = computed(() => !!this.currentUser() && !!this.accessToken());

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    // Initialize from localStorage on service creation
    this.initializeAuth();
  }

  private initializeAuth(): void {
    const token = localStorage.getItem('accessToken') || sessionStorage.getItem('accessToken');
    const userJson = localStorage.getItem('currentUser') || sessionStorage.getItem('currentUser');

    if (token && userJson) {
      try {
        this.accessToken.set(token);
        this.currentUser.set(JSON.parse(userJson));
      } catch {
        this.clearAuth();
      }
    }
  }

  private persistAuth(user: User, accessToken: string, rememberMe = true): void {
    this.currentUser.set(user);
    this.accessToken.set(accessToken);
    const storage = rememberMe ? localStorage : sessionStorage;
    const otherStorage = rememberMe ? sessionStorage : localStorage;
    otherStorage.removeItem('accessToken');
    otherStorage.removeItem('currentUser');
    storage.setItem('accessToken', accessToken);
    storage.setItem('currentUser', JSON.stringify(user));
  }

  private clearAuth(): void {
    this.currentUser.set(null);
    this.accessToken.set(null);
    localStorage.removeItem('accessToken');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('refreshToken');
    sessionStorage.removeItem('accessToken');
    sessionStorage.removeItem('currentUser');
    // Notifications are per-user; leaving them behind leaks the previous
    // account's berth/call activity into the next person to sign in.
    localStorage.removeItem('notifications');
  }

  login(credentials: AuthLoginRequest, rememberMe = true): Observable<AuthResponse> {
    this.isLoading.set(true);
    const payload: AuthLoginRequest = {
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    };
    return this.http.post<AuthResponse>(`${this.API_URL}/auth/login`, payload, { withCredentials: true }).pipe(
      tap((response) => {
        this.persistAuth(response.user, response.accessToken, rememberMe);
        if (rememberMe) {
          localStorage.setItem('rememberedEmail', payload.email);
        } else {
          localStorage.removeItem('rememberedEmail');
        }
        this.isLoading.set(false);
      }),
      catchError((error) => {
        this.isLoading.set(false);
        return throwError(() => error);
      })
    );
  }

  register(data: AuthRegisterRequest, rememberMe = true): Observable<AuthResponse> {
    this.isLoading.set(true);
    const payload: AuthRegisterRequest = {
      ...data,
      email: data.email.trim().toLowerCase(),
    };
    return this.http.post<AuthResponse>(`${this.API_URL}/auth/register`, payload, { withCredentials: true }).pipe(
      tap((response) => {
        this.persistAuth(response.user, response.accessToken, rememberMe);
        this.isLoading.set(false);
      }),
      catchError((error) => {
        this.isLoading.set(false);
        return throwError(() => error);
      })
    );
  }

  logout(): void {
    this.http.post(`${this.API_URL}/auth/logout`, {}, { withCredentials: true }).subscribe({
      next: () => this.clearAuthAndRedirect(),
      error: () => this.clearAuthAndRedirect(),
    });
  }

  clearAuthAndRedirect(): void {
    this.clearAuth();
    this.router.navigate(['/login']);
  }

  refreshToken(): Observable<{ accessToken: string }> {
    return this.http.post<{ accessToken: string }>(`${this.API_URL}/auth/refresh`, {}, { withCredentials: true }).pipe(
      tap((response) => {
        this.accessToken.set(response.accessToken);
        const storage = localStorage.getItem('accessToken') ? localStorage : sessionStorage;
        storage.setItem('accessToken', response.accessToken);
      }),
      catchError((error) => {
        this.clearAuthAndRedirect();
        return throwError(() => error);
      })
    );
  }

  /**
   * `GET /api/auth/me` responds with `{ user: {...} }`, not a bare user, so the
   * response has to be unwrapped — assigning the envelope straight to
   * `currentUser` left the signal holding `{ user: ... }` and broke
   * `hasRole()`/`isPortOps()` for anyone who refreshed their profile.
   *
   * The result is written back to whichever storage the session already uses so
   * a "don't keep me signed in" login is not silently promoted to localStorage.
   */
  getCurrentUser(): Observable<User> {
    return this.http.get<{ user: User }>(`${this.API_URL}/auth/me`).pipe(
      map((response) => response.user),
      tap((user) => {
        this.currentUser.set(user);
        const storage = localStorage.getItem('accessToken') ? localStorage : sessionStorage;
        storage.setItem('currentUser', JSON.stringify(user));
      })
    );
  }

  hasRole(roles: UserRole | UserRole[]): boolean {
    const user = this.currentUser();
    if (!user) return false;
    const roleArray = Array.isArray(roles) ? roles : [roles];
    return roleArray.includes(user.role);
  }

  isPortOps(): boolean {
    return this.hasRole(UserRole.PORT_OPS);
  }

  isShippingAgent(): boolean {
    return this.hasRole(UserRole.SHIPPING_AGENT);
  }
}