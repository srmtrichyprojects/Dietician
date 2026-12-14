import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';

type Step = 'email' | 'otp' | 'password' | 'done';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink],
  template: `
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-slate-100 p-6">
    <div class="w-full max-w-md card shadow-xl shadow-emerald-900/5 p-8">
      <img src="logo.png" alt="Trichy SRM Medical College Hospital & Research Centre" class="w-full max-w-[220px] mx-auto h-auto select-none" />
      <h1 class="text-xl font-bold text-slate-900 text-center mt-5">Reset your password</h1>

      @switch (step()) {
        @case ('email') {
          <p class="text-sm text-slate-500 text-center mt-1">Enter your registered email. We will send a 6-digit code.</p>
          <form class="mt-6 flex flex-col gap-4" (ngSubmit)="sendCode()">
            <label class="flex flex-col gap-1.5"><span class="text-xs font-medium text-slate-500">Email</span>
              <input class="input" type="email" name="email" [(ngModel)]="email" placeholder="you@hospital.com" /></label>
            <button class="btn-primary w-full py-3" type="submit" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send code' }}</button>
          </form>
        }
        @case ('otp') {
          <p class="text-sm text-slate-500 text-center mt-1">Enter the 6-digit code sent for <span class="font-medium text-slate-700">{{ email }}</span>. It is valid for 10 minutes.</p>
          <form class="mt-6 flex flex-col gap-4" (ngSubmit)="verify()">
            <label class="flex flex-col gap-1.5"><span class="text-xs font-medium text-slate-500">One-time code</span>
              <input class="input text-center tracking-[0.5em] font-semibold" name="otp" inputmode="numeric" maxlength="6" [(ngModel)]="otp" placeholder="••••••" /></label>
            <button class="btn-primary w-full py-3" type="submit" [disabled]="busy()">{{ busy() ? 'Checking…' : 'Verify code' }}</button>
            <button type="button" class="text-sm text-emerald-700 hover:underline" (click)="sendCode()">Resend code</button>
          </form>
        }
        @case ('password') {
          <p class="text-sm text-slate-500 text-center mt-1">Choose a new password (at least 8 characters).</p>
          <form class="mt-6 flex flex-col gap-4" (ngSubmit)="save()">
            <label class="flex flex-col gap-1.5"><span class="text-xs font-medium text-slate-500">New password</span>
              <input class="input" type="password" name="np" autocomplete="new-password" [(ngModel)]="pw" /></label>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-medium text-slate-500">Confirm new password</span>
              <input class="input" type="password" name="cp" autocomplete="new-password" [(ngModel)]="pw2" /></label>
            <button class="btn-primary w-full py-3" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Update password' }}</button>
          </form>
        }
        @case ('done') {
          <div class="text-center mt-6">
            <div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center text-xl font-bold">✓</div>
            <p class="font-semibold text-slate-900 mt-3">Password updated</p>
            <p class="text-sm text-slate-500 mt-1">You can now sign in with your new password.</p>
          </div>
        }
      }

      @if (error()) { <p class="mt-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5" role="alert">{{ error() }}</p> }

      <a routerLink="/login" class="block text-center text-sm font-medium text-slate-500 hover:text-emerald-700 mt-6">← Back to sign in</a>
    </div>
  </div>`
})
export class ForgotPasswordComponent {
  private api = inject(ApiService);
  step = signal<Step>('email');
  busy = signal(false);
  error = signal('');
  email = ''; otp = ''; pw = ''; pw2 = '';

  private run(call: () => import('rxjs').Observable<unknown>, ok: () => void) {
    this.error.set(''); this.busy.set(true);
    call().subscribe({ next: () => { this.busy.set(false); ok(); }, error: e => { this.busy.set(false); this.error.set(errMsg(e)); } });
  }

  sendCode() {
    if (!this.email.trim()) { this.error.set('Enter your email.'); return; }
    this.run(() => this.api.forgotPassword(this.email.trim()), () => this.step.set('otp'));
  }
  verify() {
    if (this.otp.trim().length !== 6) { this.error.set('Enter the 6-digit code.'); return; }
    this.run(() => this.api.verifyOtp(this.email.trim(), this.otp.trim()), () => this.step.set('password'));
  }
  save() {
    if (this.pw.length < 8) { this.error.set('New password must be at least 8 characters.'); return; }
    if (this.pw !== this.pw2) { this.error.set('Passwords do not match.'); return; }
    this.run(() => this.api.resetPassword(this.email.trim(), this.otp.trim(), this.pw), () => this.step.set('done'));
  }
}
