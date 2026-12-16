import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Patient } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { todayLong } from '../../core/util';
import { ConfirmListComponent, isFreezed, needsNurse } from './confirm-list.component';
import { StatusGuideComponent } from './status-guide.component';

@Component({
  selector: 'app-nurse-dashboard',
  imports: [ConfirmListComponent, StatusGuideComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Dashboard</h1>
      <p class="text-sm text-slate-500 mt-0.5">{{ today }}</p>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="rounded-2xl p-6 border bg-emerald-50 border-emerald-100">
        <p class="text-sm font-medium text-emerald-700">No. of patients</p>
        <p class="text-4xl font-bold text-slate-900 mt-2">{{ patients().length }}</p>
        <p class="text-xs text-emerald-700 mt-1">in {{ wardsText() }}</p>
      </div>
      <div class="rounded-2xl p-6 border bg-amber-50 border-amber-100">
        <p class="text-sm font-medium text-amber-700">Yet to confirm</p>
        <p class="text-4xl font-bold text-slate-900 mt-2">{{ waiting().length }}</p>
        <p class="text-xs text-amber-700 mt-1">waiting for patient confirmation / NPO acknowledgement</p>
      </div>
      <div class="rounded-2xl p-6 border bg-sky-50 border-sky-100">
        <p class="text-sm font-medium text-sky-700">Freezed</p>
        <p class="text-4xl font-bold text-slate-900 mt-2">{{ freezed().length }}</p>
        <p class="text-xs text-sky-700 mt-1">today's chart frozen and sent to the kitchen</p>
      </div>
    </div>
    <app-status-guide />
    <div class="card overflow-hidden">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h2 class="font-semibold text-slate-800">Yet to confirm</h2>
        <span class="text-xs text-slate-400">{{ waiting().length }} patients</span>
      </div>
      <app-confirm-list [patients]="waiting()" (open)="open($event)" />
    </div>
  </div>`
})
export class NurseDashboardComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);
  private auth = inject(AuthService);

  today = todayLong();
  patients = signal<Patient[]>([]);
  waiting = computed(() => this.patients().filter(needsNurse));
  freezed = computed(() => this.patients().filter(isFreezed));
  wardsText = computed(() => this.auth.user()?.wards.map(w => w.name).join(', ') || 'your wards');

  constructor() { effect(() => { this.poll.tick(); untracked(() => this.api.patients().subscribe(p => this.patients.set(p))); }); }
  open(p: Patient) { void this.router.navigate(['/nurse/confirmation'], { queryParams: { patient: p.id } }); }
}
