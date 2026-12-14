import { Component, OnDestroy, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { PatientLabFile, PatientLabTest } from '../../core/models';
import { dateTimeOf } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-patient-lab-records',
  imports: [IconComponent],
  template: `
  <div class="flex flex-col gap-5 max-w-4xl mx-auto">
    <div>
      <h1 class="text-xl sm:text-2xl font-bold text-slate-900">Lab Records</h1>
      <p class="text-sm text-slate-500 mt-0.5">Your requested tests and uploaded report files</p>
    </div>

    @if (!loaded()) {
      <div class="card p-10 text-center text-sm text-slate-400">Loading…</div>
    } @else if (!tests().length) {
      <div class="card p-10 text-center text-sm text-slate-400">Nothing to show yet</div>
    } @else {
      <div class="hidden md:block card overflow-hidden">
        <div class="overflow-x-auto overflow-y-hidden">
          <table class="w-full">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200">
                <th class="th">Test name</th>
                <th class="th">Requested date</th>
                <th class="th">Status</th>
                <th class="th">Report</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (t of tests(); track t.id) {
                <tr class="hover:bg-slate-50 transition-colors align-top">
                  <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ t.testName }}</td>
                  <td class="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">{{ fmtDateTime(t.requestedAtUtc) }}</td>
                  <td class="px-4 py-3.5 whitespace-nowrap">
                    <span class="chip" [class]="t.status === 'Reported' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">
                      {{ t.status }}
                    </span>
                  </td>
                  <td class="px-4 py-3.5 text-sm">
                    @if (t.status === 'Reported' && t.reportFiles.length) {
                      <div class="flex flex-col gap-1.5">
                        @for (f of t.reportFiles; track f.id) {
                          <div class="flex items-center gap-3 flex-wrap">
                            <span class="text-xs font-medium text-slate-800">{{ f.fileName }}</span>
                            <div class="flex items-center gap-2">
                              <button type="button" (click)="view(f)" class="text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">View</button>
                              <button type="button" (click)="download(f)" class="text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">Download</button>
                            </div>
                          </div>
                        }
                      </div>
                    } @else {
                      <span class="text-slate-400">—</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="md:hidden flex flex-col gap-3">
        @for (t of tests(); track t.id) {
          <section class="card p-4 sm:p-5 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 class="text-sm sm:text-base font-bold text-slate-900">{{ t.testName }}</h2>
                <p class="text-xs text-slate-500 mt-0.5">Requested {{ fmtDateTime(t.requestedAtUtc) }}</p>
              </div>
              <span class="chip" [class]="t.status === 'Reported' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">
                {{ t.status }}
              </span>
            </div>

            @if (t.status === 'Reported' && t.reportFiles.length) {
              <div class="border-t border-slate-100 pt-3 flex flex-col gap-2">
                @for (f of t.reportFiles; track f.id) {
                  <div class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-slate-800 truncate">{{ f.fileName }}</p>
                      <p class="text-[11px] text-slate-400">{{ fmtSize(f.sizeBytes) }}</p>
                    </div>
                    <div class="flex items-center gap-2">
                      <button type="button" class="btn-outline py-1.5 px-3 text-xs" (click)="view(f)">
                        <app-icon name="eye" size="w-4 h-4" /> View
                      </button>
                      <button type="button" class="btn-primary py-1.5 px-3 text-xs" (click)="download(f)">
                        <app-icon name="download" size="w-4 h-4" /> Download
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </section>
        }
      </div>
    }

    @if (error()) {
      <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5">{{ error() }}</p>
    }
  </div>

  @if (previewFile(); as pf) {
    <div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" (click)="closePreview()">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden fade-in" (click)="$event.stopPropagation()">
        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <p class="text-sm font-bold text-slate-900 truncate">{{ pf.fileName }}</p>
          <button type="button" class="text-slate-400 hover:text-slate-700" aria-label="Close" (click)="closePreview()"><app-icon name="x" /></button>
        </div>
        <div class="p-4 overflow-auto flex-1 bg-slate-50 flex items-center justify-center min-h-[240px]">
          @if (previewText() !== null) {
            <pre class="w-full text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-mono bg-white border border-slate-200 rounded-xl p-4">{{ previewText() }}</pre>
          } @else if (pf.contentType.startsWith('image/') && previewUrl()) {
            <img [src]="previewUrl()" [alt]="pf.fileName" class="max-w-full max-h-[65vh] rounded-lg" />
          } @else if (previewSafeUrl()) {
            <iframe [src]="previewSafeUrl()" [title]="pf.fileName" class="w-full h-[65vh] rounded-lg bg-white border border-slate-200"></iframe>
          }
        </div>
        <div class="px-5 py-3 border-t border-slate-100 flex justify-end gap-2">
          <button type="button" class="btn-outline py-1.5 px-4 text-xs" (click)="closePreview()">Close</button>
          <button type="button" class="btn-primary py-1.5 px-4 text-xs" (click)="download(pf)">Download</button>
        </div>
      </div>
    </div>
  }`
})
export class PatientLabRecordsComponent implements OnDestroy {
  private api = inject(ApiService);
  private sanitizer = inject(DomSanitizer);
  fmtDateTime = dateTimeOf;

  tests = signal<PatientLabTest[]>([]);
  loaded = signal(false);
  error = signal('');
  previewFile = signal<PatientLabFile | null>(null);
  previewUrl = signal<string | null>(null);
  previewSafeUrl = signal<SafeResourceUrl | null>(null);
  previewText = signal<string | null>(null);
  private objectUrl: string | null = null;

  constructor() {
    this.api.patientLabTests().subscribe({
      next: res => { this.tests.set(res); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }

  fmtSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  view(f: PatientLabFile) {
    this.error.set('');
    this.api.downloadPatientLabReport(f.id).subscribe({
      next: blob => {
        this.revokeUrl();
        if (f.contentType.startsWith('text/')) {
          blob.text().then(txt => {
            this.previewText.set(txt);
            this.previewUrl.set(null);
            this.previewSafeUrl.set(null);
            this.previewFile.set(f);
          });
          return;
        }
        const url = URL.createObjectURL(blob);
        this.objectUrl = url;
        this.previewText.set(null);
        this.previewUrl.set(url);
        this.previewSafeUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
        this.previewFile.set(f);
      },
      error: e => this.error.set(errMsg(e, 'Could not load report file.'))
    });
  }

  download(f: PatientLabFile) {
    this.error.set('');
    this.api.downloadPatientLabReport(f.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = f.fileName;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      },
      error: e => this.error.set(errMsg(e, 'Could not download report file.'))
    });
  }

  closePreview() { this.previewFile.set(null); this.revokeUrl(); }
  private revokeUrl() {
    if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = null; }
    this.previewUrl.set(null); this.previewSafeUrl.set(null); this.previewText.set(null);
  }
  ngOnDestroy() { this.revokeUrl(); }
}
