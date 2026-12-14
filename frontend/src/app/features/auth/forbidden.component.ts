import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, HOME } from '../../core/auth.service';

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  template: `
  <div class="min-h-screen flex items-center justify-center bg-slate-50 p-6">
    <div class="w-full max-w-md card p-8 text-center">
      <p class="text-4xl font-bold text-emerald-600">403</p>
      <h1 class="text-lg font-bold text-slate-900 mt-2">You do not have access to this portal</h1>
      <p class="text-sm text-slate-500 mt-2">Each portal can only be opened by its designated role.</p>
      <a [routerLink]="home()" class="btn-primary mt-6">Go to my portal</a>
      <button type="button" class="block mx-auto mt-4 text-sm text-slate-500 hover:text-red-600" (click)="auth.logout()">Logout</button>
    </div>
  </div>`
})
export class ForbiddenComponent {
  auth = inject(AuthService);
  home = () => HOME[this.auth.user()?.role ?? 'Doctor'];
}
