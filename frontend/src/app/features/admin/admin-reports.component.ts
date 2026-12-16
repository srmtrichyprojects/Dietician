import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AdminReportRow } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { WF_CHIP, WF_LABEL, Wf, isoToDisp } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-reports',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Reports</h1>
        <p class="text-sm text-slate-500 mt-0.5">Comprehensive nutritional, clinical and delivery records by patient</p>
      </div>
      <div class="flex items-end gap-3 flex-wrap">
        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-400">Admitted from</span>
          <input type="date" class="input" [ngModel]="from()" (ngModelChange)="from.set($event); onFilterChange()" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-400">Admitted to</span>
          <input type="date" class="input" [ngModel]="to()" (ngModelChange)="to.set($event); onFilterChange()" />
        </label>
        <div class="relative w-64">
          <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
            <app-icon name="search" size="w-4 h-4" />
          </span>
          <input type="text" class="input pl-10 w-full" placeholder="Search UHID, IP No, name"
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
            <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department</th>
            <th class="th">Ward</th><th class="th">Bed No.</th><th class="th">Doctor</th>
            <th class="th">Diet Type</th><th class="th">Status</th><th class="th">Admitted on</th><th class="th">Action</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (r of items(); track r.patientId) {
              <tr (click)="view(r.patientId)" class="hover:bg-slate-50 transition-colors cursor-pointer">
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <p class="text-sm font-semibold text-slate-800">{{ r.name }}</p>
                  <p class="text-xs font-mono text-slate-500">{{ r.uhid }}</p>
                </td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <button type="button" (click)="$event.stopPropagation(); view(r.patientId)"
                    class="font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ r.ipNo }}</button>
                </td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.department }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.ward }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.bed }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.doctorName }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.dietType }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <span class="chip" [class]="statusChip(r.status)">{{ r.status }}</span>
                </td>
                <td class="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">{{ disp(r.admittedOn) }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap" (click)="$event.stopPropagation()">
                  <button type="button" class="btn-outline py-1.5 px-3 text-xs" (click)="view(r.patientId)">View report</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="10" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No patient reports match the selected filters' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>

      @if (total() > 0) {
        <div class="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-4 flex-wrap text-xs text-slate-500">
          <span>Showing {{ rangeStart() }}–{{ rangeEnd() }} of {{ total() }} patients</span>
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
export class AdminReportsComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);

  readonly pageSize = 20;
  disp = isoToDisp;

  search = signal('');
  from = signal('');
  to = signal('');
  page = signal(1);
  items = signal<AdminReportRow[]>([]);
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

  statusChip(s: string): string {
    const wfMap: Record<string, string> = {};
    for (const k of Object.keys(WF_LABEL) as Wf[]) wfMap[WF_LABEL[k]] = WF_CHIP[k];
    if (wfMap[s]) return wfMap[s];
    if (s === 'No review') return 'bg-slate-100 text-slate-600 border-slate-200';
    return 'bg-purple-50 text-purple-700 border-purple-200';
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

  view(patientId: number) {
    this.router.navigate(['/admin/reports', patientId]);
  }

  private load() {
    this.api.adminReports({
      search: this.search().trim(),
      from: this.from(),
      to: this.to(),
      page: this.page(),
      pageSize: this.pageSize
    }).subscribe({
      next: res => { this.items.set(res.items); this.total.set(res.total); this.error.set(''); this.loaded.set(true); },
      error: e => { this.error.set(errMsg(e, 'Could not load patient reports.')); this.loaded.set(true); }
    });
  }
}
