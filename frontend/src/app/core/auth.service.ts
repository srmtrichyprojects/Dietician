import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of, tap } from 'rxjs';
import { ApiService } from './api.service';
import { Role, User } from './models';

const TOKEN_KEY = 'nc.token';
const USER_KEY = 'nc.user';

/** Where each role lands after login. */
export const HOME: Record<Role, string> = {
  Doctor: '/doctor/dashboard',
  Dietitian: '/dietitian/dashboard', Nurse: '/nurse/dashboard',
  Kitchen: '/kitchen/dashboard', Transport: '/transport/dashboard', Admin: '/admin/dashboard',
  Patient: '/patient/my-diet'
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  private _user = signal<User | null>(null);
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._user());

  constructor() {
    // restore the session (remember-me keeps it in localStorage, otherwise sessionStorage)
    const raw = this.read(USER_KEY);
    if (raw && this.token) {
      try { this._user.set(JSON.parse(raw) as User); } catch { this.clear(); }
    }
  }

  get token(): string | null { return this.read(TOKEN_KEY); }

  login(email: string, password: string, remember: boolean) {
    return this.api.login(email.trim(), password).pipe(
      tap(res => this.saveSession(res, remember)));
  }

  patientLogin(uhid: string, dateOfBirth: string, remember: boolean) {
    return this.api.patientLogin(uhid.trim(), dateOfBirth.trim()).pipe(
      tap(res => this.saveSession(res, remember)));
  }

  private saveSession(res: { token: string; user: User }, remember: boolean) {
    this.clear();
    const store = remember ? localStorage : sessionStorage;
    try { store.setItem(TOKEN_KEY, res.token); store.setItem(USER_KEY, JSON.stringify(res.user)); } catch { /* storage blocked */ }
    this._user.set(res.user);
  }

  updateUser(u: User) {
    this._user.set(u);
    for (const s of [localStorage, sessionStorage]) {
      try { if (s.getItem(USER_KEY)) s.setItem(USER_KEY, JSON.stringify(u)); } catch { /* ignore */ }
    }
  }

  /** The one and only way out: tells the server, wipes the session, returns to the login page. */
  logout() {
    const done = () => { this.clear(); this._user.set(null); void this.router.navigateByUrl('/login'); };
    if (!this.token) { done(); return; }
    this.api.logout().pipe(catchError(() => of(null))).subscribe(done);
  }

  /** Used by the interceptor when the server says 401 (expired / invalid token): no server call needed. */
  forceLogout() { this.clear(); this._user.set(null); void this.router.navigateByUrl('/login'); }

  private read(k: string): string | null {
    try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; }
  }
  private clear() {
    for (const s of [localStorage, sessionStorage]) {
      try { s.removeItem(TOKEN_KEY); s.removeItem(USER_KEY); } catch { /* ignore */ }
    }
  }
}
