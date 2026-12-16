import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AdminPatientReport, LabTestPriority } from '../../core/models';
import { download, fmtQty, makePdf } from '../../core/export';
import { dateTimeOf, isoToDisp } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-report-detail',
  imports: [RouterLink, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div class="flex flex-col gap-1">
        <a routerLink="/admin/reports" class="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900 print:hidden w-fit">
          <app-icon name="back" size="w-4 h-4" />
          <span>Back to Reports</span>
        </a>
        <h1 class="text-2xl font-bold text-slate-900">Patient Report</h1>
      </div>
      @if (report(); as r) {
        <button type="button" class="btn-primary print:hidden" (click)="exportPdf(r)">Download PDF</button>
      }
    </div>

    @if (error()) {
      <div class="card p-8 text-center text-sm text-red-600">{{ error() }}</div>
    } @else if (!report()) {
      <div class="card p-10 text-center text-sm text-slate-400">Loading patient report…</div>
    } @else {
      @let r = report()!;

      <!-- Single Patient Details Tile -->
      <section class="card p-6 print:break-inside-avoid">
        <div class="mb-4 pb-3 border-b border-slate-100">
          <h2 class="font-bold text-slate-900 text-lg">{{ r.name }}</h2>
          <div class="flex items-center gap-4 mt-1 flex-wrap">
            <span class="text-sm text-slate-500">UHID: <span class="font-mono font-medium text-emerald-700">{{ r.uhid }}</span></span>
            <span class="text-sm text-slate-500">IP No: <span class="font-mono font-medium text-slate-700">{{ r.ipNo }}</span></span>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div><span class="text-xs text-slate-400 block">Age</span><span class="font-medium text-slate-800">{{ r.age }} yrs</span></div>
          <div><span class="text-xs text-slate-400 block">Sex</span><span class="font-medium text-slate-800">{{ r.sex === 'F' ? 'Female' : 'Male' }}</span></div>
          <div><span class="text-xs text-slate-400 block">Department</span><span class="font-medium text-slate-800">{{ r.department }}</span></div>
          <div><span class="text-xs text-slate-400 block">Ward</span><span class="font-medium text-slate-800">{{ r.ward }}</span></div>
          <div><span class="text-xs text-slate-400 block">Bed No.</span><span class="font-medium text-slate-800">{{ r.bed }}</span></div>
          <div><span class="text-xs text-slate-400 block">Admitted On</span><span class="font-medium text-slate-800">{{ disp(r.admittedOn) }}</span></div>
          <div class="col-span-2"><span class="text-xs text-slate-400 block">Condition / Diagnosis</span><span class="font-medium text-slate-800">{{ r.condition }}</span></div>
        </div>
      </section>

      <!-- Doctor's Review -->
      <section class="card p-6 flex flex-col gap-4 print:break-inside-avoid">
        <h2 class="font-semibold text-slate-800 border-b border-slate-100 pb-3">Doctor's Review</h2>
        @if (r.mode) {
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
            <div><p class="text-xs text-slate-400">Doctor</p><p class="font-medium text-slate-800">{{ r.doctorName || '—' }}</p></div>
            <div><p class="text-xs text-slate-400">Dietitian</p><p class="font-medium text-slate-800">{{ r.dietitianName || '—' }}</p></div>
            <div><p class="text-xs text-slate-400">Feeding Mode</p><p class="font-semibold text-slate-800">{{ r.mode }}</p></div>
            <div><p class="text-xs text-slate-400">Duration &amp; Start</p><p class="font-medium text-slate-800">{{ r.days ?? '—' }} day(s) · {{ r.startDate ? disp(r.startDate) : '—' }}</p></div>
            <div class="sm:col-span-4"><p class="text-xs text-slate-400">Prescription Summary</p><p class="font-medium text-slate-800">{{ r.summary || '—' }}</p></div>
            <div class="sm:col-span-2"><p class="text-xs text-slate-400">Clinical Notes</p><p class="text-slate-700">{{ r.clinicalNotes || '—' }}</p></div>
            <div class="sm:col-span-2"><p class="text-xs text-slate-400">Remarks</p><p class="text-slate-700">{{ r.remarks || '—' }}</p></div>
          </div>
        } @else {
          <p class="text-sm text-slate-400">No diet order prescribed yet.</p>
        }
      </section>

      <!-- Diet Chart / Menu Plan -->
      <section class="card overflow-hidden print:break-inside-avoid">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 class="font-semibold text-slate-800">Diet Chart &amp; Menu Plan</h2>
          <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Total {{ totalKcal() }} kcal</span>
        </div>
        @if (planDays().length === 0) {
          <div class="px-5 py-8 text-center text-sm text-slate-400">No diet chart items</div>
        } @else {
          @for (g of planDays(); track g.day) {
            <div class="border-t first:border-t-0 border-slate-100">
              <div class="px-6 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                <span class="text-sm font-semibold text-slate-800">Day {{ g.day }}</span>
                <span class="text-xs font-semibold text-emerald-700">{{ g.kcal }} kcal</span>
              </div>
              <div class="overflow-x-auto overflow-y-hidden">
                <table class="w-full">
                  <thead><tr class="bg-slate-50 border-b border-slate-200">
                    <th class="th">Meal Slot</th><th class="th">Code</th><th class="th">Food Item</th>
                    <th class="th">Quantity</th><th class="th">Calories</th><th class="th">Instruction</th>
                  </tr></thead>
                  <tbody class="divide-y divide-slate-100">
                    @for (it of g.items; track $index) {
                      <tr>
                        <td class="px-4 py-3 text-sm font-medium text-slate-800 whitespace-nowrap">{{ it.slot }}</td>
                        <td class="px-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">{{ it.foodCode || '—' }}</td>
                        <td class="px-4 py-3 text-sm text-slate-700">{{ it.foodName }}</td>
                        <td class="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{{ fmt(it.quantity) }} {{ it.unit }}</td>
                        <td class="px-4 py-3 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ it.calories }} kcal</td>
                        <td class="px-4 py-3 text-sm text-slate-500">{{ it.instruction || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        }
      </section>

      <!-- Status Timeline -->
      <section class="card p-6 flex flex-col gap-4 print:break-inside-avoid">
        <h2 class="font-semibold text-slate-800 border-b border-slate-100 pb-3">Status Timeline</h2>
        <div class="flex flex-col gap-3">
          @for (t of r.timeline; track t.step) {
            <div class="flex items-center justify-between gap-4 border border-slate-100 rounded-xl px-4 py-3 bg-slate-50/50">
              <div>
                <p class="text-sm font-semibold text-slate-800">{{ t.step }}</p>
                <p class="text-xs text-slate-500 mt-0.5">{{ t.detail }}</p>
              </div>
              <span class="chip shrink-0" [class]="timelineChip(t.status)">{{ t.status }}</span>
            </div>
          } @empty {
            <p class="text-sm text-slate-400">No workflow timeline recorded yet.</p>
          }
        </div>
      </section>

      <!-- Delivery & Consumption Summary -->
      <section class="card overflow-hidden print:break-inside-avoid">
        <div class="px-6 py-4 border-b border-slate-100">
          <h2 class="font-semibold text-slate-800">Delivery &amp; Consumption Summary</h2>
          <div class="grid grid-cols-2 sm:grid-cols-6 gap-3 mt-4">
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p class="text-[11px] text-slate-500">Total Meals</p><p class="text-xl font-bold text-slate-900">{{ r.totalMeals }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p class="text-[11px] text-slate-500">Delivered</p><p class="text-xl font-bold text-slate-900">{{ r.deliveredMeals }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p class="text-[11px] text-slate-500">Received</p><p class="text-xl font-bold text-slate-900">{{ r.receivedMeals }}</p>
            </div>
            <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p class="text-[11px] text-emerald-700">Fully Consumed</p><p class="text-xl font-bold text-slate-900">{{ r.fullyConsumed }}</p>
            </div>
            <div class="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p class="text-[11px] text-amber-700">Partially Consumed</p><p class="text-xl font-bold text-slate-900">{{ r.partiallyConsumed }}</p>
            </div>
            <div class="rounded-xl border border-red-200 bg-red-50 p-3">
              <p class="text-[11px] text-red-700">Not Consumed</p><p class="text-xl font-bold text-slate-900">{{ r.notConsumed }}</p>
            </div>
          </div>
        </div>
        <div class="overflow-x-auto overflow-y-hidden">
          <table class="w-full">
            <thead><tr class="bg-slate-50 border-b border-slate-200">
              <th class="th">Day</th><th class="th">Slot</th><th class="th">Food</th>
              <th class="th">Stage</th><th class="th">Consumption</th><th class="th">Reason</th><th class="th">Received by</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (m of r.meals; track $index) {
                <tr>
                  <td class="px-4 py-3 text-sm font-medium text-slate-700 whitespace-nowrap">Day {{ m.day }}</td>
                  <td class="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">{{ m.slot }}</td>
                  <td class="px-4 py-3 text-sm text-slate-700">{{ m.food }}</td>
                  <td class="px-4 py-3 whitespace-nowrap"><span class="chip bg-slate-100 text-slate-700 border-slate-200">{{ m.stage }}</span></td>
                  <td class="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">{{ m.response || '—' }}</td>
                  <td class="px-4 py-3 text-sm text-slate-500">{{ m.reason || '—' }}</td>
                  <td class="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{{ m.receivedBy || '—' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="px-5 py-8 text-center text-sm text-slate-400">No meal logs recorded</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Lab Records -->
      <section class="card overflow-hidden print:break-inside-avoid">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 class="font-semibold text-slate-800">Lab Records</h2>
          <span class="text-xs text-slate-400">{{ r.labTests.length }} test{{ r.labTests.length === 1 ? '' : 's' }}</span>
        </div>
        @if (downloadError()) {
          <p class="mx-6 mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{{ downloadError() }}</p>
        }
        <div class="overflow-x-auto overflow-y-hidden">
          <table class="w-full">
            <thead><tr class="bg-slate-50 border-b border-slate-200">
              <th class="th">Order</th><th class="th">Test Name</th><th class="th">Instruction</th>
              <th class="th">Priority</th><th class="th">Status</th><th class="th">Report</th><th class="th">Requested at</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (t of r.labTests; track t.id) {
                <tr>
                  <td class="px-4 py-3 text-sm font-mono text-slate-700 whitespace-nowrap">{{ t.sortOrder }}</td>
                  <td class="px-4 py-3 text-sm font-semibold text-slate-800">{{ t.testName }}</td>
                  <td class="px-4 py-3 text-sm text-slate-600">{{ t.instruction || '—' }}</td>
                  <td class="px-4 py-3 whitespace-nowrap"><span class="chip" [class]="priorityChip(t.priority)">{{ t.priority }}</span></td>
                  <td class="px-4 py-3 whitespace-nowrap"><span class="chip" [class]="t.status === 'Reported' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ t.status }}</span></td>
                  <td class="px-4 py-3 text-sm">
                    @if (t.reportFiles.length > 0) {
                      <div class="flex flex-col gap-1">
                        @for (f of t.reportFiles; track f.id) {
                          <button type="button" (click)="downloadReport(f.id, f.fileName)"
                            class="text-left font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">
                            {{ f.fileName }}
                          </button>
                        }
                      </div>
                    } @else {
                      <span class="text-xs text-slate-400">—</span>
                    }
                  </td>
                  <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{{ when(t.requestedAtUtc) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="px-5 py-8 text-center text-sm text-slate-400">No lab tests recorded</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Queries Summary -->
      <section class="card p-6 flex flex-col gap-4 print:break-inside-avoid">
        <h2 class="font-semibold text-slate-800 border-b border-slate-100 pb-3">Queries Summary</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p class="text-xs text-slate-500">Total Queries</p><p class="text-2xl font-bold text-slate-900 mt-1">{{ r.queries.total }}</p>
          </div>
          <div class="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p class="text-xs text-amber-700">Pending Queries</p><p class="text-2xl font-bold text-slate-900 mt-1">{{ r.queries.pending }}</p>
          </div>
          <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p class="text-xs text-emerald-700">Resolved Queries</p><p class="text-2xl font-bold text-slate-900 mt-1">{{ r.queries.resolved }}</p>
          </div>
        </div>
      </section>
    }
  </div>`
})
export class AdminReportDetailComponent {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  disp = isoToDisp;
  when = dateTimeOf;
  fmt = fmtQty;

  report = signal<AdminPatientReport | null>(null);
  error = signal('');
  downloadError = signal('');

  totalKcal = computed(() => (this.report()?.planItems ?? []).reduce((acc, i) => acc + i.calories, 0));
  planDays = computed(() => {
    const map = new Map<number, { day: number; kcal: number; items: AdminPatientReport['planItems'] }>();
    for (const it of this.report()?.planItems ?? []) {
      const d = it.dayNumber || 1;
      let g = map.get(d);
      if (!g) { g = { day: d, kcal: 0, items: [] }; map.set(d, g); }
      g.items.push(it);
      g.kcal += it.calories;
    }
    return [...map.values()].sort((a, b) => a.day - b.day);
  });

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('patientId'));
    if (!id) {
      this.error.set('Invalid patient ID.');
      return;
    }
    this.api.adminReportDetail(id).subscribe({
      next: r => this.report.set(r),
      error: () => this.error.set('Could not load patient report.')
    });
  }

  timelineChip(s: string): string {
    if (s === 'Done') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'Declined') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }

  priorityChip(p: LabTestPriority): string {
    if (p === 'High') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  }

  downloadReport(fileId: number, fileName: string) {
    this.downloadError.set('');
    this.api.downloadAdminLabReport(fileId).subscribe({
      next: blob => download(fileName, blob, blob.type || 'application/octet-stream'),
      error: e => this.downloadError.set(errMsg(e, 'Could not download report file.'))
    });
  }

  exportPdf(r: AdminPatientReport) {
    const rows: string[][] = [
      ['1. Patient Details', `${r.name} | UHID: ${r.uhid} | IP: ${r.ipNo} | ${r.age} yrs / ${r.sex}`],
      ['Ward & Admission', `${r.department} - ${r.ward} - Bed ${r.bed} | Admitted ${this.disp(r.admittedOn)} | ${r.condition}`],
      ['Care Team', `Doctor: ${r.doctorName || '-'} | Dietitian: ${r.dietitianName || '-'}`],
      ['2. Doctor Review', r.mode ? `${r.mode} (${r.summary || '-'}) | ${r.days ?? '-'} days from ${r.startDate ? this.disp(r.startDate) : '-'}` : 'No active diet order'],
      ['Clinical Notes / Remarks', `Notes: ${r.clinicalNotes || '-'} | Remarks: ${r.remarks || '-'}`],
      ['3. Diet Chart', r.planItems.length
        ? r.planItems.map(i => `Day ${i.dayNumber} · ${i.slot}: ${i.foodName} (${this.fmt(i.quantity)} ${i.unit}, ${i.calories} kcal)`).join('\n')
        : 'No chart items'],
      ['Total Calories', `${this.totalKcal()} kcal`],
      ['4. Status Timeline', r.timeline.length ? r.timeline.map(t => `${t.step}: ${t.status} (${t.detail})`).join('\n') : 'No timeline'],
      ['5. Delivery & Consumption', `Meals: ${r.totalMeals} | Delivered: ${r.deliveredMeals} | Received: ${r.receivedMeals} | Fully: ${r.fullyConsumed} | Partial: ${r.partiallyConsumed} | Not Consumed: ${r.notConsumed}`],
      ['6. Lab Records', r.labTests.length ? r.labTests.map(t => `#${t.sortOrder} ${t.testName} [${t.priority}] - ${t.status}`).join('\n') : 'No lab tests'],
      ['7. Queries Summary', `Total: ${r.queries.total} | Pending: ${r.queries.pending} | Resolved: ${r.queries.resolved}`]
    ];

    const bytes = makePdf(
      `NutriCare Patient Report - ${r.name}`,
      `UHID: ${r.uhid} | IP No: ${r.ipNo} | ${r.department} / ${r.ward} / Bed ${r.bed}`,
      ['Section', 'Details'],
      rows,
      [180, 560]
    );
    download(`patient-report-${r.uhid}.pdf`, new Uint8Array(bytes), 'application/pdf');
  }
}
