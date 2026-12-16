import { Component, effect, inject, signal, computed, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Patient } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { todayLong } from '../../core/util';
import { WardSelectComponent, matchesDeptWard } from './ward-select.component';

@Component({
  selector: 'app-dashboard',
  imports: [WardSelectComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p class="text-sm text-slate-500 mt-0.5">{{ today }}</p>
      </div>
      <app-ward-select [(department)]="department" [(ward)]="ward" />
    </div>

    <div class="grid grid-cols-3 gap-4">
      <div class="rounded-2xl p-6 flex flex-col gap-2 border bg-emerald-50 border-emerald-100">
        <span class="text-sm font-medium text-slate-600">Wards handled</span>
        <span class="text-4xl font-bold text-slate-900">{{ wardCount() }}</span>
        <span class="text-xs text-slate-600">{{ scopeLabel() ?? 'All assigned wards' }}</span>
      </div>
      <div class="rounded-2xl p-6 flex flex-col gap-2 border bg-amber-50 border-amber-100">
        <span class="text-sm font-medium text-slate-600">Pending cases</span>
        <span class="text-4xl font-bold text-slate-900">{{ pending().length }}</span>
        <span class="text-xs text-slate-600">in {{ scopeLabel() ?? 'all wards' }}</span>
      </div>
      <div class="rounded-2xl p-6 flex flex-col gap-2 border bg-slate-50 border-slate-200">
        <span class="text-sm font-medium text-slate-600">Total Cases</span>
        <span class="text-4xl font-bold text-slate-900">{{ scoped().length }}</span>
        <span class="text-xs text-slate-600">Across all wards</span>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h2 class="font-semibold text-slate-800">Patient list</h2>
        <span class="text-xs text-slate-400">{{ pending().length }} awaiting prescription</span>
      </div>
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department</th><th class="th">Ward</th><th class="th">Bed No.</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (p of pending(); track p.id) {
            <tr (click)="open(p)" class="hover:bg-slate-50 transition-colors cursor-pointer">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ p.name }}</p><p class="text-xs font-mono text-slate-500">{{ p.uhid }}</p></td>
              <td class="px-4 py-3.5 text-xs font-mono text-slate-600">{{ p.ipNo }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600">{{ p.department }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600">{{ p.ward }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600">{{ p.bed }}</td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="px-5 py-10 text-center text-sm text-slate-400">{{ loaded() ? 'No patients awaiting prescription' : 'Loading…' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  </div>`
})
export class DashboardComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);

  today = todayLong();
  department = signal('all');
  ward = signal('all');
  patients = signal<Patient[]>([]);
  loaded = signal(false);

  scopeLabel = computed(() => this.ward() !== 'all' ? this.ward() : this.department() !== 'all' ? this.department() : null);
  scoped = computed(() => this.patients().filter(p => matchesDeptWard(p, this.department(), this.ward())));
  pending = computed(() => this.scoped().filter(p => !p.prescribed));
  wardCount = computed(() => new Set(this.scoped().map(p => p.ward)).size);

  constructor() {
    // loads once, then again on every poll (~15 s) so new / changed patients appear by themselves
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  private load() { this.api.patients().subscribe({ next: p => { this.patients.set(p); this.loaded.set(true); }, error: () => this.loaded.set(true) }); }
  open(p: Patient) { void this.router.navigate(['/doctor/patients', p.id]); }
}
