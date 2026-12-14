import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AdminDashboard } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { dateTimeOf, todayLong } from '../../core/util';

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink],
  template: `
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Dashboard</h1>
      <p class="text-sm text-slate-500 mt-0.5">{{ today }}</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="rounded-2xl p-6 flex flex-col gap-2 border bg-emerald-50 border-emerald-100">
        <span class="text-sm font-medium text-emerald-800">Total Users</span>
        <span class="text-4xl font-bold text-slate-900">{{ data()?.totalUsers ?? '—' }}</span>
        <span class="text-xs text-emerald-700">Active portal staff accounts</span>
      </div>
      <div class="rounded-2xl p-6 flex flex-col gap-2 border bg-white border-slate-200">
        <span class="text-sm font-medium text-slate-600">Departments</span>
        <span class="text-4xl font-bold text-slate-900">{{ data()?.departmentsCount ?? '—' }}</span>
        <span class="text-xs text-slate-500">Clinical departments configured</span>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h2 class="font-semibold text-slate-800">Recent audit logs</h2>
          <p class="text-xs text-slate-400 mt-0.5">Latest 10 recorded system activities</p>
        </div>
        <a routerLink="/admin/work-logs" class="text-sm font-semibold text-emerald-700 hover:text-emerald-900">View all</a>
      </div>
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Time</th><th class="th">User</th><th class="th">Role</th><th class="th">Action</th><th class="th">Details</th><th class="th">Patient</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (l of data()?.recentLogs ?? []; track l.id) {
              <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{{ when(l.timestampUtc) }}</td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <p class="text-sm font-semibold text-slate-800">{{ l.userName }}</p>
                  @if (l.staffId) { <p class="text-xs font-mono text-slate-400">{{ l.staffId }}</p> }
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <span class="chip bg-slate-100 text-slate-700 border-slate-200">{{ l.role || '—' }}</span>
                </td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">{{ l.action }}</td>
                <td class="px-4 py-3 text-sm text-slate-700 max-w-md">{{ l.details }}</td>
                <td class="px-4 py-3 whitespace-nowrap">
                  @if (l.patientUhid || l.patientName) {
                    <p class="text-sm font-medium text-slate-800">{{ l.patientName || '—' }}</p>
                    @if (l.patientUhid) { <p class="text-xs font-mono text-slate-400">{{ l.patientUhid }}</p> }
                  } @else {
                    <span class="text-xs text-slate-400">—</span>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="px-5 py-10 text-center text-sm text-slate-400">{{ loaded() ? 'No audit logs recorded yet' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>`
})
export class AdminDashboardComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  readonly today = todayLong();
  when = dateTimeOf;

  data = signal<AdminDashboard | null>(null);
  loaded = signal(false);

  constructor() {
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  private load() {
    this.api.adminDashboard().subscribe({
      next: d => { this.data.set(d); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }
}
