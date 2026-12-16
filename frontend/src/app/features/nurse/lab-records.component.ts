import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { LabTest, LabTestPriority, LabTestReportFile, LabTestStatus } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { todayLong } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.jpg', '.jpeg', '.png'];

@Component({
  selector: 'app-nurse-lab-records',
  imports: [IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Lab Records</h1>
      <p class="text-sm text-slate-500 mt-0.5">{{ today }} · attach lab report files for your ward's patients</p>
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
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Test name</th><th class="th">Instruction</th><th class="th">Priority</th><th class="th">Status</th><th class="th">Action</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (r of rows(); track r.id) {
            <tr class="hover:bg-slate-50 transition-colors align-top">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ r.patientName }}</p><p class="text-xs font-mono text-slate-500">{{ r.uhid }}</p></td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                <button type="button" (click)="openModal(r)" class="font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ r.ipNo }}</button>
              </td>
              <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ r.testName }}@if (r.isMandatory) {<span class="text-red-600">*</span>}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600">{{ r.instruction || '—' }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap"><span class="chip" [class]="priorityChip(r.priority)">{{ r.priority }}</span></td>
              <td class="px-4 py-3.5 whitespace-nowrap"><span class="chip" [class]="r.status === 'Reported' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ r.status }}</span></td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (r.status === 'Pending') {
                  <button type="button" class="btn-primary py-1.5 px-4" (click)="openModal(r)">Upload report</button>
                } @else {
                  <div class="flex flex-col items-start gap-1.5">
                    <button type="button" class="btn-outline py-1 px-3 text-xs" (click)="openModal(r)">Add file</button>
                    @for (f of r.reportFiles; track f.id) {
                      <button type="button" (click)="download(f)" class="text-left text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ f.fileName }}</button>
                    }
                  </div>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No lab tests' : 'Loading…' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
    @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
    @if (toast()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 w-fit">{{ toast() }}</p> }
  </div>

  @if (active(); as t) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4" (click)="closeModal()">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg flex flex-col overflow-hidden fade-in" (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 class="font-bold text-slate-900">{{ t.status === 'Reported' ? 'Add Lab Report Files' : 'Upload Lab Report' }}</h3>
          <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-600" aria-label="Close"><app-icon name="x" /></button>
        </div>

        <div class="p-6 flex flex-col gap-4 text-sm">
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-2 gap-3">
            <div><span class="text-xs text-slate-400 block">Patient</span><span class="font-semibold text-slate-800">{{ t.patientName }}</span></div>
            <div><span class="text-xs text-slate-400 block">UHID</span><span class="font-mono font-medium text-emerald-700">{{ t.uhid }}</span></div>
            <div class="col-span-2"><span class="text-xs text-slate-400 block">Test name</span><span class="font-semibold text-slate-800">{{ t.testName }}@if (t.isMandatory) {<span class="text-red-600">*</span>}</span></div>
            <div class="col-span-2"><span class="text-xs text-slate-400 block">Doctor's instruction</span><span class="text-slate-700">{{ t.instruction || '—' }}</span></div>
          </div>

          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-slate-500">Attach report file(s) · PDF, JPG, PNG (max 10 MB each)</span>
            <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              class="input py-2 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              (change)="onFiles($event)" />
          </label>

          @if (selectedFiles().length) {
            <div class="border border-slate-200 rounded-xl divide-y divide-slate-100">
              @for (f of selectedFiles(); track $index; let i = $index) {
                <div class="px-3.5 py-2 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-sm font-medium text-slate-800 truncate">{{ f.name }}</p>
                    <p class="text-xs text-slate-400">{{ fmtSize(f.size) }}</p>
                  </div>
                  <button type="button" (click)="removeFile(i)" class="text-slate-400 hover:text-red-600 p-1" aria-label="Remove file"><app-icon name="x" size="w-4 h-4" /></button>
                </div>
              }
            </div>
          }

          @if (uploadError()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ uploadError() }}</p> }
        </div>

        <div class="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <button type="button" class="btn-outline" (click)="closeModal()">Cancel</button>
          <button type="button" class="btn-primary" [disabled]="selectedFiles().length === 0 || uploading()" (click)="upload()">{{ uploading() ? 'Uploading…' : 'Upload' }}</button>
        </div>
      </div>
    </div>
  }`
})
export class LabRecordsComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  today = todayLong();
  tabs: LabTestStatus[] = ['Pending', 'Reported'];
  tab = signal<LabTestStatus>('Pending');
  all = signal<LabTest[]>([]);
  loaded = signal(false);
  error = signal('');
  toast = signal('');

  active = signal<LabTest | null>(null);
  selectedFiles = signal<File[]>([]);
  uploadError = signal('');
  uploading = signal(false);

  private sorted = computed(() => {
    const rank: Record<LabTestPriority, number> = { High: 0, Low: 1 };
    return [...this.all()].sort((a, b) =>
      rank[a.priority] - rank[b.priority]
      || a.sortOrder - b.sortOrder
      || a.requestedAtUtc.localeCompare(b.requestedAtUtc)
      || a.id - b.id);
  });
  rows = computed(() => this.sorted().filter(t => t.status === this.tab()));
  countOf = (s: LabTestStatus) => this.all().filter(t => t.status === s).length;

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
    return p === 'High' ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';
  }

  openModal(t: LabTest) {
    this.active.set(t); this.selectedFiles.set([]); this.uploadError.set('');
  }
  closeModal() { if (!this.uploading()) { this.active.set(null); this.selectedFiles.set([]); this.uploadError.set(''); } }

  onFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    if (!picked.length) return;
    const valid: File[] = [];
    const errors: string[] = [];
    for (const f of picked) {
      const ext = f.name.includes('.') ? '.' + f.name.split('.').pop()!.toLowerCase() : '';
      if (!ALLOWED_EXT.includes(ext)) { errors.push(`"${f.name}": only PDF, JPG, or PNG files are allowed.`); continue; }
      if (f.size <= 0) { errors.push(`"${f.name}": file is empty.`); continue; }
      if (f.size > MAX_BYTES) { errors.push(`"${f.name}": exceeds the 10 MB limit.`); continue; }
      valid.push(f);
    }
    this.uploadError.set(errors.join(' '));
    if (valid.length) this.selectedFiles.update(cur => [...cur, ...valid]);
  }

  removeFile(i: number) { this.selectedFiles.update(cur => cur.filter((_, idx) => idx !== i)); }

  fmtSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  upload() {
    const t = this.active(); const files = this.selectedFiles();
    if (!t || files.length === 0) return;
    this.uploading.set(true); this.uploadError.set('');
    this.api.uploadLabReports(t.id, files).subscribe({
      next: () => {
        this.uploading.set(false); this.active.set(null); this.selectedFiles.set([]);
        this.poll.refreshNow(); this.load();
        this.toast.set('Lab report uploaded.'); setTimeout(() => this.toast.set(''), 3000);
      },
      error: e => { this.uploading.set(false); this.uploadError.set(errMsg(e)); }
    });
  }

  download(f: LabTestReportFile) {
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
}
