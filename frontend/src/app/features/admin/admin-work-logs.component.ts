import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AuditLogItem } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { dateTimeOf } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-work-logs',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Work Logs</h1>
        <p class="text-sm text-slate-500 mt-0.5">Complete system audit trail across all portals</p>
      </div>
      <div class="flex items-end gap-3 flex-wrap">
        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-400">From</span>
          <input type="date" class="input" [ngModel]="from()" (ngModelChange)="from.set($event); onFilterChange()" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-400">To</span>
          <input type="date" class="input" [ngModel]="to()" (ngModelChange)="to.set($event); onFilterChange()" />
        </label>
        <div class="relative w-64">
          <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
            <app-icon name="search" size="w-4 h-4" />
          </span>
          <input type="text" class="input pl-10 w-full" placeholder="Search user, action, patient"
            [ngModel]="search()" (ngModelChange)="onSearchInput($event)" />
        </div>
        @if (search() || from() || to()) {
          <button type="button" class="btn-outline" (click)="clearFilters()">Clear</button>
        }
      </div>
    </div>

    @if (error()) {
      <p class="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{{ error() }}</p>
    }

    <div class="card overflow-hidden">
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Time</th><th class="th">User</th><th class="th">Role</th>
            <th class="th">Action</th><th class="th">Details</th><th class="th">Patient</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (l of items(); track l.id) {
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
              <tr><td colspan="6" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No work logs match the selected filters' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>

      @if (total() > 0) {
        <div class="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-4 flex-wrap text-xs text-slate-500">
          <span>Showing {{ rangeStart() }}–{{ rangeEnd() }} of {{ total() }} entries</span>
          <div class="flex items-center gap-2">
            <button type="button" class="btn-outline py-1.5 px-3 text-xs" [disabled]="page() <= 1" (click)="go(page() - 1)">Previous</button>
            <span class="font-medium text-slate-700">Page {{ page() }} of {{ totalPages() }}</span>
            <button type="button" class="btn-outline py-1.5 px-3 text-xs" [disabled]="page() >= totalPages()" (click)="go(page() + 1)">Next</button>
          </div>
        </div>
      }
    </div>
  </div>`
})
export class AdminWorkLogsComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  readonly pageSize = 20;
  when = dateTimeOf;

  search = signal('');
  from = signal('');
  to = signal('');
  page = signal(1);
  items = signal<AuditLogItem[]>([]);
  total = signal(0);
  loaded = signal(false);
  error = signal('');

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  rangeStart = computed(() => this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1);
  rangeEnd = computed(() => Math.min(this.total(), this.page() * this.pageSize));

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.poll.tick();
      untracked(() => this.load());
    });
  }

  onSearchInput(val: string) {
    this.search.set(val);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page.set(1); this.load(); }, 250);
  }

  onFilterChange() {
    this.page.set(1);
    this.load();
  }

  clearFilters() {
    this.search.set('');
    this.from.set('');
    this.to.set('');
    this.page.set(1);
    this.load();
  }

  go(p: number) {
    if (p < 1 || p > this.totalPages()) return;
    this.page.set(p);
    this.load();
  }

  private load() {
    this.api.adminWorkLogs({
      search: this.search().trim(),
      from: this.from(),
      to: this.to(),
      page: this.page(),
      pageSize: this.pageSize
    }).subscribe({
      next: res => { this.items.set(res.items); this.total.set(res.total); this.error.set(''); this.loaded.set(true); },
      error: e => { this.error.set(errMsg(e, 'Could not load work logs.')); this.loaded.set(true); }
    });
  }
}
