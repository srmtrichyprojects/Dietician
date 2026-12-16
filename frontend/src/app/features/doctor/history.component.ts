import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NavService } from '../../core/nav.service';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { LabTest, LabTestReportFile, HistoryRow, PatientRecord } from '../../core/models';
import { dateTimeOf, groupLabTestsByDay, isoToDisp, responseClass } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';
import { DoctorLabTableComponent } from './doctor-lab-table.component';

@Component({
  selector: 'app-history',
  imports: [FormsModule, IconComponent, DoctorLabTableComponent],
  template: `
  @if (!orderId()) {
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">History</h1>
      <p class="text-sm text-slate-500 mt-0.5">Patients you have prescribed diets for</p>
    </div>
    <button type="button" class="btn-outline" [disabled]="downloading() || rows().length === 0" (click)="downloadTable()">{{ downloading() ? 'Preparing…' : 'Download table (Excel)' }}</button>
    </div>

    <div class="flex flex-wrap items-end gap-3">
      <div class="relative w-80">
        <input class="input" type="text" autocomplete="off" name="hs" placeholder="Search by UHID, IP No or name…"
               [ngModel]="search()" (ngModelChange)="search.set($event); suggOpen.set(true)" (focus)="suggOpen.set(true)" (blur)="closeSugg()" />
        @if (suggOpen() && suggestions().length) {
          <div class="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden">
            @for (r of suggestions(); track r.patientId) {
              <button type="button" (mousedown)="pick(r.ipNo)" class="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-slate-50 text-left">
                <span class="font-semibold text-slate-800">{{ r.name }}</span><span class="font-mono text-xs text-slate-400">{{ r.ipNo }}</span>
              </button>
            }
          </div>
        }
      </div>
      <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">From</span>
        <input type="date" class="text-sm border border-slate-200 rounded-xl px-3 py-2 text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" name="f" [ngModel]="from()" (ngModelChange)="from.set($event)" /></label>
      <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">To</span>
        <input type="date" class="text-sm border border-slate-200 rounded-xl px-3 py-2 text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" name="t" [ngModel]="to()" (ngModelChange)="to.set($event)" /></label>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full text-sm">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            @for (c of cols; track c) { <th class="th">{{ c }}</th> }
            <th class="th"></th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (r of rows(); track r.orderId) {
              <tr (click)="openRecord(r)" class="hover:bg-slate-50 transition-colors cursor-pointer">
                <td class="px-4 py-3.5 text-slate-500 whitespace-nowrap">{{ disp(r.date) }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ r.name }}</p><p class="text-xs font-mono text-slate-500">{{ r.uhid }}</p></td>
                <td class="px-4 py-3.5 whitespace-nowrap"><span class="font-mono text-xs font-semibold text-emerald-700 underline decoration-dotted underline-offset-2">{{ r.ipNo }}</span></td>
                <td class="px-4 py-3.5 text-slate-600 whitespace-nowrap">{{ r.department }}</td>
                <td class="px-4 py-3.5 text-slate-600 whitespace-nowrap">{{ r.ward }}</td>
                <td class="px-4 py-3.5 text-slate-600 whitespace-nowrap">{{ r.bed }}</td>
                <td class="px-4 py-3.5 text-slate-600">{{ r.condition }}</td>
                <td class="px-4 py-3.5 text-slate-600 whitespace-nowrap">{{ r.dietType }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap"><button type="button" class="btn-outline py-1 px-3 text-xs" (click)="$event.stopPropagation(); downloadPdf(r.orderId, r.uhid)">Download</button></td>
              </tr>
            } @empty {
              <tr><td colspan="9" class="py-12 text-center text-slate-400 text-sm">{{ loaded() ? 'No records found.' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>
  }

  @if (orderId() && rec(); as r) {
    <div class="flex flex-col gap-4">
      <button type="button" (click)="back()" class="flex items-center gap-1.5 text-sm text-emerald-700 hover:text-emerald-800 font-medium w-fit"><app-icon name="back" size="w-4 h-4" /> Back</button>
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm w-full flex flex-col overflow-hidden fade-in">
        <div class="flex items-start justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
          <div>
            <div class="text-xs font-bold text-slate-400 uppercase tracking-widest">Complete Patient Record</div>
            <div class="text-xl font-bold text-slate-900 mt-0.5">{{ r.name }}</div>
            <div class="text-xs text-slate-500 mt-0.5">{{ r.ipNo }} · {{ r.uhid }} · {{ disp(r.date) }}</div>
          </div>
        </div>

        <div class="px-6 py-5 flex flex-col gap-3 text-sm">
          @for (sec of sections; track sec.key) {
            @let open = isOpen(sec.key);
            <section class="bg-white border border-slate-200 rounded-2xl flex-shrink-0">
              <button type="button"
                      (click)="toggleSection(sec.key)"
                      [id]="'history-hdr-' + sec.key"
                      [attr.aria-expanded]="open"
                      [attr.aria-controls]="'history-sec-' + sec.key"
                      [class.rounded-2xl]="!open"
                      [class.rounded-t-2xl]="open"
                      class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 transition-colors">
                <span class="flex items-center gap-2.5 font-semibold text-slate-800">
                  <span class="num shrink-0">{{ sec.num }}</span>
                  <span>{{ sec.title }}</span>
                </span>
                <svg class="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200"
                     [class.rotate-180]="open"
                     fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              @if (open) {
                <div [id]="'history-sec-' + sec.key"
                     role="region"
                     [attr.aria-labelledby]="'history-hdr-' + sec.key"
                     class="px-4 pb-4 pt-3 border-t border-slate-100">
                  @switch (sec.key) {
                    @case ('patient') {
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                        @for (kv of patientRows(r); track kv[0]) {
                          <div class="flex items-start justify-between gap-3 pb-2 border-b border-slate-100">
                            <span class="text-slate-500 shrink-0">{{ kv[0] }}</span>
                            <span class="font-medium text-slate-800 text-right break-words min-w-0">{{ kv[1] }}</span>
                          </div>
                        }
                      </div>
                    }
                    @case ('doctor') {
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                        @for (kv of orderRows(r); track kv[0]) {
                          <div class="flex items-start justify-between gap-3 pb-2 border-b border-slate-100">
                            <span class="text-slate-500 shrink-0">{{ kv[0] }}</span>
                            <span class="font-medium text-slate-800 text-right break-words min-w-0">{{ kv[1] }}</span>
                          </div>
                        }
                      </div>
                    }
                    @case ('dietitian') {
                      @if (!r.chartPrescribed) { <div class="text-slate-400 italic">Dietitian has not prescribed the chart yet.</div> }
                      @else if (r.plan.length === 0) { <div class="text-slate-400 italic">No diet plan on record.</div> }
                      @else {
                        <div class="border border-slate-200 rounded-xl overflow-x-auto">
                          <table class="w-full text-xs">
                            <thead class="bg-slate-50 border-b border-slate-200"><tr><th class="text-left px-3 py-2 font-semibold text-slate-500">Meal time</th><th class="text-left px-3 py-2 font-semibold text-slate-500">Food</th></tr></thead>
                            <tbody class="divide-y divide-slate-100">
                              @for (l of r.plan; track $index) { <tr><td class="px-3 py-2 font-medium text-slate-700">{{ r.days > 1 ? 'Day ' + l.dayNumber + ' · ' : '' }}{{ l.slot }}</td><td class="px-3 py-2 text-slate-600 break-words">{{ foodLabel(l.food) }}</td></tr> }
                            </tbody>
                          </table>
                        </div>
                      }
                    }
                    @case ('nurse') {
                      <div class="border border-slate-200 rounded-xl px-4 py-2.5 text-slate-700 break-words">{{ r.confirmationText }}</div>
                    }
                    @case ('consumption') {
                      @if (r.consumption.length === 0) { <div class="text-slate-400 italic">No consumption reports on record.</div> }
                      @else {
                        <div class="flex flex-col gap-2">
                          @for (day of days(r); track day) {
                            <div class="border border-slate-200 rounded-xl overflow-x-auto">
                              <div class="bg-slate-50 px-4 py-2 font-semibold text-slate-800 text-sm">Day {{ day }}</div>
                              <div class="divide-y divide-slate-100">
                                @for (l of logOf(r, day); track l.slot) {
                                  <div class="px-4 py-2 flex items-center justify-between gap-3">
                                    <div class="min-w-0"><span class="font-medium text-slate-700">{{ l.slot }}</span><span class="text-slate-400"> · {{ foodLabel(l.food) }}</span>
                                      @if (l.response && l.response !== 'Fully consumed' && l.reason) { <p class="text-xs text-slate-500 mt-0.5 break-words">“{{ l.reason }}”</p> }</div>
                                    @if (!l.delivered) { <span class="text-xs text-slate-400 whitespace-nowrap">Not delivered yet</span> }
                                    @else if (l.response) { <span class="chip" [class]="resp(l.response)">{{ l.response }}</span> }
                                    @else { <span class="text-xs text-slate-400 whitespace-nowrap">Awaiting nurse report</span> }
                                  </div>
                                }
                              </div>
                            </div>
                          }
                        </div>
                      }
                    }
                    @case ('lab') {
                      @let groups = labGroups(r.labReports);
                      @if (!groups.length) {
                        <div class="text-slate-400 italic">No lab reports for this patient.</div>
                      } @else {
                        <div class="flex flex-col gap-4">
                          @for (g of groups; track g.dateIso) {
                            <div class="flex flex-col gap-2">
                              <h4 class="text-xs font-semibold text-slate-600">{{ g.dateLabel }}</h4>
                              <div class="border border-slate-200 rounded-xl overflow-x-auto">
                                <app-doctor-lab-table [tests]="g.tests" emptyText="No lab reports for this patient." (download)="downloadLabReport($event)" />
                              </div>
                            </div>
                          }
                        </div>
                      }
                    }
                  }
                </div>
              }
            </section>
          }
        </div>

        <div class="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 flex-shrink-0">
          <button type="button" class="btn-outline" (click)="back()">Back</button>
          <button type="button" class="btn-primary" (click)="download(r)">Download (PDF)</button>
        </div>
      </div>
    </div>
  }
  @if (error()) { <p class="text-sm text-red-600 mt-3">{{ error() }}</p> }`,
  styles: [`.num { width: 1.5rem; height: 1.5rem; border-radius: 9999px; background: #059669; color: #fff; font-size: .75rem; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }`]
})
export class HistoryComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private nav = inject(NavService);

  /** route param of history/:orderId - when set, the patient's record opens as its own page */
  orderId = input<string>();
  downloading = signal(false);

  cols = ['Date', 'UHID/Name', 'IP No', 'Department', 'Ward', 'Bed No.', 'Condition', 'Diet Type'];
  disp = isoToDisp;
  resp = responseClass;

  all = signal<HistoryRow[]>([]);
  loaded = signal(false);
  search = signal('');
  from = signal('');
  to = signal('');
  suggOpen = signal(false);
  rec = signal<PatientRecord | null>(null);
  openSections = signal<Set<string>>(new Set());
  readonly sections = [
    { key: 'patient', num: 1, title: 'Patient Details' },
    { key: 'doctor', num: 2, title: 'Doctor Review' },
    { key: 'dietitian', num: 3, title: 'Dietitian Review' },
    { key: 'nurse', num: 4, title: 'Nurse Confirmation' },
    { key: 'consumption', num: 5, title: 'Consumption Log' },
    { key: 'lab', num: 6, title: 'Lab Reports' }
  ] as const;
  foodCodes = signal<Record<string, string>>({});
  error = signal('');
  labGroups = (tests: LabTest[]) => groupLabTestsByDay(tests);

  rows = computed(() => {
    const q = this.search().trim().toUpperCase(), f = this.from(), t = this.to();
    return this.all().filter(r => this.match(r, q) && (!f || r.date >= f) && (!t || r.date <= t));
  });

  suggestions = computed(() => {
    const q = this.search().trim().toUpperCase();
    if (!q) return [];
    return this.all().filter(r => this.match(r, q)).filter((r, i, a) => a.findIndex(x => x.patientId === r.patientId) === i).slice(0, 6);
  });

  constructor() {
    effect(() => {
      const id = this.orderId();
      untracked(() => {
        this.rec.set(null); this.openSections.set(new Set());
        if (id) this.api.record(Number(id)).subscribe({ next: x => this.rec.set(x), error: e => this.error.set(errMsg(e)) });
      });
    });
    this.api.history().subscribe({ next: r => { this.all.set(r); this.loaded.set(true); }, error: e => { this.loaded.set(true); this.error.set(errMsg(e)); } });
    this.api.foods().subscribe({
      next: list => this.foodCodes.set(Object.fromEntries(list.map(f => [f.name.trim().toLowerCase(), f.code]))),
      error: () => { }
    });
  }

  foodLabel(food: string): string {
    if (!food) return food;
    const map = this.foodCodes();
    return food.split(',').map(part => {
      const name = part.trim();
      const code = map[name.toLowerCase()];
      return code ? `${code} · ${name}` : name;
    }).join(', ');
  }

  private match(r: HistoryRow, q: string) { return !q || [r.uhid, r.ipNo, r.name].some(v => v.toUpperCase().includes(q)); }
  pick(ip: string) { this.search.set(ip); this.suggOpen.set(false); }
  closeSugg() { setTimeout(() => this.suggOpen.set(false), 180); }

  isOpen(key: string): boolean { return this.openSections().has(key); }
  toggleSection(key: string) {
    const next = new Set(this.openSections());
    if (next.has(key)) next.delete(key); else next.add(key);
    this.openSections.set(next);
  }

  private base() { return this.router.url.split('/history')[0]; }
  openRecord(r: HistoryRow) { void this.router.navigateByUrl(`${this.base()}/history/${r.orderId}`); }
  back() { this.nav.back(`${this.base()}/history`); }

  downloadLabReport(f: LabTestReportFile) {
    this.api.downloadLabReport(f.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = f.fileName;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      },
      error: e => this.error.set(errMsg(e, 'Could not download report file.'))
    });
  }

  patientRows(r: PatientRecord): [string, string][] {
    return [['UHID No', r.uhid], ['IP No', r.ipNo], ['Department', r.department], ['Ward', r.ward], ['Bed No', r.bed], ['Record Date', isoToDisp(r.date)],
    ['Condition', r.condition], ['Age / Sex', `${r.age} yrs · ${r.sex === 'F' ? 'Female' : 'Male'}`]];
  }
  orderRows(r: PatientRecord): [string, string][] {
    return [['Feeding Mode', r.mode], ['Prescription', r.prescription], ['Duration', `${r.days} days`], ['Ordered by', r.doctorName ?? '—'],
    ['Clinical notes', r.clinicalNotes || '—'], ['Remarks', r.remarks || '—']];
  }
  days(r: PatientRecord) { return [...new Set(r.consumption.map(c => c.day))]; }
  logOf(r: PatientRecord, d: number) { return r.consumption.filter(c => c.day === d); }

  private save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  /** One patient: details + history rows as PDF. */
  download(r: PatientRecord) { this.downloadPdf(r.orderId, r.uhid); }
  downloadPdf(orderId: number, uhid: string) {
    this.error.set('');
    this.api.recordPdf(orderId).subscribe({ next: blob => this.save(blob, `${uhid}_record.pdf`), error: e => this.error.set(errMsg(e, 'Could not download the record.')) });
  }

  /** The whole (filtered) table as Excel; each patient name inside the file links to that patient's own sheet. */
  downloadTable() {
    this.downloading.set(true); this.error.set('');
    this.api.historyExcel(this.search().trim() || undefined, this.from() || undefined, this.to() || undefined).subscribe({
      next: blob => { this.downloading.set(false); this.save(blob, `History_${new Date().toISOString().slice(0, 10)}.xlsx`); },
      error: e => { this.downloading.set(false); this.error.set(errMsg(e, 'Could not download the table.')); }
    });
  }
}
