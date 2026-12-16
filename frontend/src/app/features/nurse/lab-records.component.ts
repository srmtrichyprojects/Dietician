import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { LabTest, LabTestPriority, LabTestReportFile } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { todayLong } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.jpg', '.jpeg', '.png'];

interface PatientLab { patientId: number; patientName: string; uhid: string; ipNo: string; tests: LabTest[]; done: number; total: number; complete: boolean; }

@Component({
  selector: 'app-nurse-lab-records',
  imports: [IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Lab Records</h1>
      <p class="text-sm text-slate-500 mt-0.5">{{ today }} · open a patient to upload the report of every test the doctor requested</p>
    </div>

    <div class="flex items-center gap-1 border-b border-slate-200 -mb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      @for (t of tabs; track t) {
        <button type="button" (click)="tab.set(t)" class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap"
          [class]="tab() === t ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
          {{ t }}
          <span class="text-xs font-semibold px-1.5 py-0.5 rounded-full" [class]="t === 'Pending' && countOf(t) > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'">{{ countOf(t) }}</span>
        </button>
      }
    </div>

    <div class="card overflow-x-auto overflow-y-hidden">
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Status</th><th class="th">Action</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (r of rows(); track r.patientId) {
            <tr class="hover:bg-slate-50 transition-colors cursor-pointer" (click)="open(r)">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ r.patientName }}</p><p class="text-xs font-mono text-slate-500">{{ r.uhid }}</p></td>
              <td class="px-4 py-3.5 whitespace-nowrap font-mono text-xs font-semibold text-slate-600">{{ r.ipNo }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (r.complete) {
                  <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Completed</span>
                } @else {
                  <span class="chip bg-amber-50 text-amber-700 border-amber-200">Pending</span>
                  <p class="text-xs text-slate-500 mt-1">{{ r.done }}/{{ r.total }} uploaded</p>
                }
              </td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                <button type="button" [class]="r.complete ? 'btn-outline py-1.5 px-4' : 'btn-primary py-1.5 px-4'" (click)="open(r); $event.stopPropagation()">{{ r.complete ? 'View' : 'Upload report' }}</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No patients' : 'Loading…' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
    @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
    @if (toast()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 w-fit">{{ toast() }}</p> }
  </div>

  @if (active(); as p) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4" (click)="close()">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl flex flex-col overflow-hidden fade-in" style="max-height:88vh" (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h3 class="font-bold text-slate-900">{{ p.patientName }} <span class="font-mono text-sm font-medium text-emerald-700">{{ p.uhid }}</span></h3>
            <p class="text-xs text-slate-500 mt-0.5">{{ p.done }}/{{ p.total }} reports uploaded</p>
          </div>
          <div class="flex items-center gap-3">
            @if (hasFiles(p)) {
              <button type="button" class="btn-outline py-1.5 px-3 text-xs" [disabled]="zipping()" (click)="downloadAll(p)">{{ zipping() ? 'Preparing…' : 'Download all' }}</button>
            }
            <button type="button" (click)="close()" class="text-slate-400 hover:text-slate-600" aria-label="Close"><app-icon name="x" /></button>
          </div>
        </div>

        <div class="overflow-y-auto flex-1 min-h-0">
          <table class="w-full">
            <thead><tr class="bg-slate-50 border-b border-slate-200">
              <th class="th">Test name</th><th class="th">Instruction</th><th class="th">Priority</th><th class="th">Report</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (t of p.tests; track t.id) {
                <tr class="align-top">
                  <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ t.testName }}@if (t.isMandatory) {<span class="text-red-600">*</span>}<p class="text-[11px] font-mono font-normal text-slate-400 mt-0.5">{{ t.orderCode }}</p></td>
                  <td class="px-4 py-3.5 text-sm text-slate-600">{{ t.instruction || '—' }}</td>
                  <td class="px-4 py-3.5 whitespace-nowrap"><span class="chip" [class]="priorityChip(t.priority)">{{ t.priority }}</span></td>
                  <td class="px-4 py-3.5">
                    @if (t.status === 'Reported') {
                      <div class="flex flex-col items-start gap-1.5">
                        @for (f of t.reportFiles; track f.id) {
                          <button type="button" (click)="download(f)" class="text-left text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2 flex items-center gap-1">{{ f.fileName }}</button>
                        }
                        <span class="text-[11px] text-slate-400">Click a file to download</span>
                      </div>
                    } @else {
                      <input #fi type="file" multiple class="hidden" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" (change)="onPick($event, t)" />
                      <button type="button" class="btn-primary py-1 px-3 text-xs" [disabled]="uploadingId() === t.id" (click)="fi.click()">{{ uploadingId() === t.id ? 'Uploading…' : 'Upload' }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @if (uploadError()) { <p class="m-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ uploadError() }}</p> }
        </div>
        <div class="px-6 py-3 border-t border-slate-100 text-xs text-slate-400 shrink-0">PDF, JPG, PNG · max 10 MB per file · <span class="text-red-600">*</span> mandatory test</div>
      </div>
    </div>
  }`
})
export class LabRecordsComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  today = todayLong();
  tabs = ['Pending', 'Completed'] as const;
  tab = signal<'Pending' | 'Completed'>('Pending');
  all = signal<LabTest[]>([]);
  loaded = signal(false);
  error = signal('');
  toast = signal('');

  activeId = signal<number | null>(null);
  uploadError = signal('');
  uploadingId = signal<number | null>(null);
  zipping = signal(false);

  /** One row per patient: every test the doctor requested counts, so a patient is Completed only when all of them are uploaded. */
  patients = computed<PatientLab[]>(() => {
    const rank: Record<LabTestPriority, number> = { High: 0, Low: 1 };
    const by = new Map<number, LabTest[]>();
    for (const t of this.all()) (by.get(t.patientId) ?? by.set(t.patientId, []).get(t.patientId)!).push(t);
    return [...by.values()].map(tests => {
      tests.sort((a, b) => rank[a.priority] - rank[b.priority] || a.sortOrder - b.sortOrder || a.requestedAtUtc.localeCompare(b.requestedAtUtc) || a.id - b.id);
      const done = tests.filter(t => t.status === 'Reported').length;
      return { patientId: tests[0].patientId, patientName: tests[0].patientName, uhid: tests[0].uhid, ipNo: tests[0].ipNo, tests, done, total: tests.length, complete: done === tests.length };
    }).sort((a, b) => a.patientName.localeCompare(b.patientName));
  });
  rows = computed(() => this.patients().filter(p => this.tab() === 'Completed' ? p.complete : !p.complete));
  countOf = (t: 'Pending' | 'Completed') => this.patients().filter(p => t === 'Completed' ? p.complete : !p.complete).length;
  active = computed(() => this.patients().find(p => p.patientId === this.activeId()) ?? null);
  hasFiles = (p: PatientLab) => p.tests.some(t => t.reportFiles.length > 0);

  constructor() {
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  private load() {
    this.api.nurseLabTests().subscribe({
      next: list => { this.all.set(list); this.loaded.set(true); },
      error: e => { this.loaded.set(true); this.error.set(errMsg(e)); }
    });
  }

  priorityChip(p: LabTestPriority) {
    return p === 'High' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-slate-100 text-slate-600 border-slate-200';
  }

  open(p: PatientLab) { this.activeId.set(p.patientId); this.uploadError.set(''); }
  close() { if (this.uploadingId() === null) { this.activeId.set(null); this.uploadError.set(''); } }

  onPick(ev: Event, t: LabTest) {
    const input = ev.target as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    if (!picked.length) return;
    const errors: string[] = [];
    const valid: File[] = [];
    for (const f of picked) {
      const ext = f.name.includes('.') ? '.' + f.name.split('.').pop()!.toLowerCase() : '';
      if (!ALLOWED_EXT.includes(ext)) { errors.push(`"${f.name}": only PDF, JPG, or PNG files are allowed.`); continue; }
      if (f.size <= 0) { errors.push(`"${f.name}": file is empty.`); continue; }
      if (f.size > MAX_BYTES) { errors.push(`"${f.name}": exceeds the 10 MB limit.`); continue; }
      valid.push(f);
    }
    this.uploadError.set(errors.join(' '));
    if (!valid.length) return;
    this.uploadingId.set(t.id);
    this.api.uploadLabReports(t.id, valid).subscribe({
      next: updated => {
        this.uploadingId.set(null);
        this.all.update(list => list.map(x => x.id === updated.id ? updated : x));
        this.poll.refreshNow();
        this.toast.set(`${t.testName}: report uploaded.`); setTimeout(() => this.toast.set(''), 3000);
      },
      error: e => { this.uploadingId.set(null); this.uploadError.set(errMsg(e)); }
    });
  }

  private save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  download(f: LabTestReportFile) {
    this.api.downloadLabReport(f.id).subscribe({
      next: blob => this.save(blob, f.fileName),
      error: e => this.uploadError.set(errMsg(e, 'Could not download report file.'))
    });
  }

  downloadAll(p: PatientLab) {
    this.zipping.set(true); this.uploadError.set('');
    this.api.downloadPatientLabZip(p.patientId).subscribe({
      next: blob => { this.zipping.set(false); this.save(blob, `LabFiles_${p.uhid}.zip`); },
      error: e => { this.zipping.set(false); this.uploadError.set(errMsg(e, 'Could not download the reports.')); }
    });
  }
}
