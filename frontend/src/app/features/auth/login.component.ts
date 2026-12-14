import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, HOME } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-slate-100 p-4 sm:p-6">
    <div class="w-full max-w-md">
      <div class="card shadow-xl shadow-emerald-900/5 p-6 sm:p-8">
        <img src="logo.png" alt="Trichy SRM Medical College Hospital & Research Centre" class="w-full max-w-xs mx-auto h-auto select-none" />

        <div class="text-center mt-6">
          <h1 class="text-xl font-bold text-slate-900">Welcome to NutriCare</h1>
          <p class="text-sm text-slate-500 mt-1">Hospital diet management · sign in to continue</p>
        </div>

        <div class="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="Login mode">
          <button type="button" role="tab" [attr.aria-selected]="mode() === 'staff'" (click)="switchMode('staff')"
            class="py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors"
            [class]="mode() === 'staff' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'">
            Staff login
          </button>
          <button type="button" role="tab" [attr.aria-selected]="mode() === 'patient'" (click)="switchMode('patient')"
            class="py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors"
            [class]="mode() === 'patient' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'">
            Patient login
          </button>
        </div>

        @if (mode() === 'staff') {
          <form class="mt-6 flex flex-col gap-4" (ngSubmit)="submit()" novalidate>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-slate-500">Email</span>
              <input class="input" type="email" name="email" autocomplete="username" placeholder="you@hospital.com"
                     [(ngModel)]="email" [disabled]="busy()" />
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-slate-500">Password</span>
              <div class="relative">
                <input class="input pr-11" [type]="show() ? 'text' : 'password'" name="password" autocomplete="current-password"
                       placeholder="Enter your password" [(ngModel)]="password" [disabled]="busy()" />
                <button type="button" (click)="show.set(!show())" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        [attr.aria-label]="show() ? 'Hide password' : 'Show password'">
                  <app-icon [name]="show() ? 'eyeoff' : 'eye'" />
                </button>
              </div>
            </label>

            <div class="flex items-center justify-between">
              <label class="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
                <input type="checkbox" name="remember" [(ngModel)]="remember" class="w-4 h-4 rounded border-slate-300 accent-emerald-600" />
                Remember me
              </label>
              <a routerLink="/forgot-password" class="text-sm font-medium text-emerald-700 hover:underline">Forgot password?</a>
            </div>

            @if (error()) {
              <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5" role="alert">{{ error() }}</p>
            }

            <button type="submit" class="btn-primary w-full py-3" [disabled]="busy()">
              {{ busy() ? 'Signing in…' : 'Sign in' }}
            </button>
          </form>
        } @else {
          <form class="mt-6 flex flex-col gap-4" (ngSubmit)="submitPatient()" novalidate>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-slate-500">UHID</span>
              <input class="input" type="text" name="uhid" autocomplete="off" placeholder="e.g. UHID-20243"
                     [(ngModel)]="uhid" [disabled]="busy()" />
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-slate-500">Date of birth</span>
              <input class="input" type="date" name="dob" [(ngModel)]="dob" [disabled]="busy()" />
            </label>

            <label class="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
              <input type="checkbox" name="rememberPat" [(ngModel)]="remember" class="w-4 h-4 rounded border-slate-300 accent-emerald-600" />
              Remember me
            </label>

            @if (error()) {
              <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5" role="alert">{{ error() }}</p>
            }

            <button type="submit" class="btn-primary w-full py-3" [disabled]="busy()">
              {{ busy() ? 'Logging in…' : 'Login' }}
            </button>
          </form>
        }
      </div>
      <p class="text-center text-xs text-slate-400 mt-5">
        {{ mode() === 'patient' ? 'Access is limited to currently admitted patients.' : 'Access is limited to authorised hospital staff.' }}
      </p>
    </div>
  </div>`
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  mode = signal<'staff' | 'patient'>('staff');
  email = '';
  password = '';
  uhid = '';
  dob = '';
  remember = false;
  show = signal(false);
  busy = signal(false);
  error = signal('');

  switchMode(m: 'staff' | 'patient') {
    if (this.busy()) return;
    this.mode.set(m);
    this.error.set('');
  }

  submit() {
    if (this.busy()) return;
    if (!this.email.trim() || !this.password) { this.error.set('Enter your email and password.'); return; }
    this.error.set('');
    this.busy.set(true);
    this.auth.login(this.email, this.password, this.remember).subscribe({
      next: res => { this.busy.set(false); void this.router.navigateByUrl(HOME[res.user.role]); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e, 'Sign-in failed. Please try again.')); }
    });
  }

  submitPatient() {
    if (this.busy()) return;
    if (!this.uhid.trim() || !this.dob) { this.error.set('Enter your UHID and date of birth.'); return; }
    this.error.set('');
    this.busy.set(true);
    this.auth.patientLogin(this.uhid, this.dob, this.remember).subscribe({
      next: res => { this.busy.set(false); void this.router.navigateByUrl(HOME[res.user.role]); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e, 'UHID or date of birth is incorrect')); }
    });
  }
}
