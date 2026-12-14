import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-coming-soon',
  template: `
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-slate-100 p-6">
    <div class="w-full max-w-md card shadow-xl shadow-emerald-900/5 p-8 text-center">
      <img src="logo.png" alt="Trichy SRM Medical College Hospital & Research Centre" class="w-full max-w-[220px] mx-auto h-auto" />
      <h1 class="text-lg font-bold text-slate-900 mt-6">{{ user()?.role }} portal</h1>
      <p class="text-sm text-slate-500 mt-2">Welcome, {{ user()?.fullName }}. This portal is delivered in the next release of the project. Your account and login are already working.</p>
      <button type="button" class="btn-outline mt-6" (click)="auth.logout()">Logout</button>
    </div>
  </div>`
})
export class ComingSoonComponent {
  auth = inject(AuthService);
  user = this.auth.user;
}
