import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly currentUser = signal<User | null>(null);
  readonly user = this.currentUser.asReadonly();

  /** Details typed at registration or login, kept in memory only, so confirming needs just the code. */
  readonly pending = signal<{ email: string; password: string } | null>(null);

  async load(): Promise<void> {
    try {
      const me = await firstValueFrom(this.http.get<{ user: User | null }>('/api/auth/me'));
      this.currentUser.set(me.user);
    } catch {
      this.currentUser.set(null); // public pages still work when the server does not
    }
  }

  async register(name: string, email: string, password: string): Promise<void> {
    await this.post('register', { name, email, password });
    this.pending.set({ email, password });
  }

  async verifyEmail(email: string, code: string, password: string): Promise<void> {
    this.currentUser.set(await this.post<User>('verify-email', { email, code, password }));
    this.pending.set(null);
  }

  resendCode(email: string): Promise<void> {
    return this.post('resend-code', { email });
  }

  async login(email: string, password: string): Promise<void> {
    this.currentUser.set(await this.post<User>('login', { email, password }));
  }

  async logout(): Promise<void> {
    await this.post('logout', {});
    this.currentUser.set(null);
  }

  forgotPassword(email: string): Promise<void> {
    return this.post('forgot-password', { email });
  }

  resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    return this.post('reset-password', { email, code, newPassword });
  }

  private async post<T = void>(path: string, body: object): Promise<T> {
    // Angular copies this cookie into the X-XSRF-TOKEN header.
    if (!this.document.cookie.includes('XSRF-TOKEN=')) {
      await firstValueFrom(this.http.get('/api/auth/csrf'));
    }
    return firstValueFrom(this.http.post<T>(`/api/auth/${path}`, body));
  }
}

export const signedIn: CanActivateFn = (_route, state) =>
  inject(AuthService).user() !== null ||
  inject(Router).createUrlTree(['/login'], { queryParams: { next: state.url } });

export const signedOut: CanActivateFn = () =>
  inject(AuthService).user() === null || inject(Router).createUrlTree(['/trees']);
