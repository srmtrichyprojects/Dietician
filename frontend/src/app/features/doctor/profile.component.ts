import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';

@Component({
  selector: 'app-profile',
  imports: [FormsModule],
  template: `
  <div class="flex flex-col gap-6 max-w-2xl">
    <h1 class="text-2xl font-bold text-slate-900">Profile</h1>

    @if (user(); as u) {
      <div class="card p-6 flex items-start gap-5">
        <div class="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center text-2xl font-bold text-emerald-700 flex-shrink-0">{{ u.initials }}</div>
        <div class="flex-1">
          <h2 class="text-lg font-bold text-slate-900">{{ u.fullName }}</h2>
          <p class="text-sm text-slate-500">{{ u.designation }}</p>
          <p class="text-sm text-slate-500">Hospital ID: {{ u.hospitalId }}@if (u.registrationNo) { · Reg: {{ u.registrationNo }} }</p>
          <div class="mt-3 flex gap-4 text-sm text-slate-600 flex-wrap"><span>{{ u.email }}</span><span>{{ u.phone }}</span></div>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-sm text-slate-600">{{ u.onDuty ? 'On duty' : 'Off duty' }}</span>
          <button type="button" role="switch" [attr.aria-checked]="u.onDuty" aria-label="On duty" (click)="toggleDuty(u.onDuty)"
            class="w-12 h-6 rounded-full transition-colors relative flex-shrink-0" [class]="u.onDuty ? 'bg-emerald-600' : 'bg-slate-300'">
            <span class="absolute left-0 top-1 w-4 h-4 rounded-full bg-white shadow transition-transform" [class]="u.onDuty ? 'translate-x-7' : 'translate-x-1'"></span>
          </button>
        </div>
      </div>

      @if (u.wards.length) {
      <div class="card p-6">
        <h3 class="font-semibold text-slate-800 mb-1">Wards assigned</h3>
        <p class="text-xs text-slate-400 mb-4">Ward number · Department</p>
        <div class="flex flex-wrap gap-2">
          @for (w of u.wards; track w.id) {
            <span class="text-sm font-medium bg-emerald-50 text-emerald-700 border border-emerald-100 px-4 py-1.5 rounded-full">{{ w.name }} · {{ w.department }}</span>
          }
        </div>
      </div>
      }
    }

    <div class="card p-6">
      <div class="flex items-center justify-between gap-4">
        <div>
          <h3 class="font-semibold text-slate-800">Password</h3>
          <p class="text-xs text-slate-400 mt-0.5">Keep your account secure by updating your password regularly</p>
        </div>
        @if (!formOpen()) { <button type="button" class="btn-outline flex-shrink-0" (click)="openForm()">Change password</button> }
      </div>
      @if (done()) { <p class="text-sm text-emerald-600 mt-3">Password updated successfully.</p> }

      @if (formOpen()) {
        <form class="flex flex-col gap-3 mt-5 pt-5 border-t border-slate-100 fade-in" (ngSubmit)="save()">
          <label class="flex flex-col gap-1.5"><span class="text-xs text-slate-500 font-medium">Current password</span>
            <input class="input" type="password" name="cur" autocomplete="current-password" [(ngModel)]="current" /></label>
          <label class="flex flex-col gap-1.5"><span class="text-xs text-slate-500 font-medium">New password</span>
            <input class="input" type="password" name="nw" autocomplete="new-password" [(ngModel)]="next" /></label>
          <label class="flex flex-col gap-1.5"><span class="text-xs text-slate-500 font-medium">Confirm new password</span>
            <input class="input" type="password" name="cf" autocomplete="new-password" [(ngModel)]="confirm" /></label>
          @if (msg()) { <p class="text-sm text-red-600">{{ msg() }}</p> }
          <div class="flex items-center gap-3 mt-1">
            <button type="submit" class="btn-primary" [disabled]="busy()">{{ busy() ? 'Updating…' : 'Update password' }}</button>
            <button type="button" class="btn-outline" (click)="closeForm()">Cancel</button>
          </div>
        </form>
      }
    </div>
  </div>`
})
export class ProfileComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);

  user = this.auth.user;
  formOpen = signal(false);
  done = signal(false);
  busy = signal(false);
  msg = signal('');
  current = ''; next = ''; confirm = '';

  constructor() { this.api.me().subscribe(u => this.auth.updateUser(u)); }

  toggleDuty(on: boolean) { this.api.setDuty(!on).subscribe(u => this.auth.updateUser(u)); }

  openForm() { this.done.set(false); this.formOpen.set(true); }
  closeForm() { this.formOpen.set(false); this.current = this.next = this.confirm = ''; this.msg.set(''); }

  save() {
    if (!this.current) { this.msg.set('Enter your current password.'); return; }
    if (this.next.length < 8) { this.msg.set('New password must be at least 8 characters.'); return; }
    if (this.next !== this.confirm) { this.msg.set('Passwords do not match.'); return; }
    this.busy.set(true); this.msg.set('');
    this.api.changePassword(this.current, this.next).subscribe({
      next: () => { this.busy.set(false); this.closeForm(); this.done.set(true); setTimeout(() => this.done.set(false), 3000); },
      error: e => { this.busy.set(false); this.msg.set(errMsg(e)); }
    });
  }
}
