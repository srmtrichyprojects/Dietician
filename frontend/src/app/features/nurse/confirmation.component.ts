import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ConfirmService } from '../../core/confirm.service';
import { errMsg } from '../../core/auth.interceptor';
import { Chart, Food, Patient } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { ChartPreviewComponent, chartToPreview } from '../../shared/chart-preview.component';
import { IconComponent } from '../../shared/icon.component';
import { ConfirmListComponent, isFreezed, needsNurse } from './confirm-list.component';
import { StatusGuideComponent } from './status-guide.component';

@Component({
  selector: 'app-confirmation',
  imports: [FormsModule, ConfirmListComponent, StatusGuideComponent, ChartPreviewComponent, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Confirmation</h1>
        <p class="text-sm text-slate-500 mt-0.5">Open a patient to preview the dietitian's chart and confirm it with the patient (NPO patients: acknowledge the instruction)</p>
      </div>
      <input class="input w-72" name="q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search by UHID, IP No or name…" aria-label="Search" />
    </div>
    <app-status-guide />
    @if (loadError()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ loadError() }}</p> }
    <div class="card overflow-hidden"><app-confirm-list [patients]="list()" (open)="openPatient($event)" /></div>
  </div>

  @if (active(); as p) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4" (click)="close()">
      <div class="bg-white rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col overflow-hidden fade-in" style="max-height:88vh" (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 class="font-bold text-slate-900">Diet Summary Preview{{ isNpo() ? ' · NPO Instruction' : '' }}</h3>
          <button type="button" class="text-slate-400 hover:text-slate-600" aria-label="Close" (click)="close()"><app-icon name="x" /></button>
        </div>

        <div class="px-6 py-5 flex flex-col gap-5 overflow-y-auto flex-1 min-h-0">
          <div class="bg-emerald-50 border border-emerald-100 rounded-xl p-4">
            <p class="font-bold text-emerald-900 text-base">{{ p.name }}</p>
            <p class="text-emerald-700 text-xs mt-0.5">{{ p.ipNo }} · {{ p.uhid }} · {{ p.bed }}</p>
            <p class="text-emerald-700 text-xs mt-1">{{ chart()?.doctorName }}</p>
          </div>
          @if (p.order?.confirmation === 'Declined') {
            <p class="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">A query has been raised with the dietitian. You can confirm once the patient agrees to the revised chart.</p>
          }
          @if (chart() && foodsLoaded()) { <app-chart-preview [data]="preview()!" /> }
          @else { <p class="text-sm text-slate-400">Loading chart…</p> }

          @if (frozenView()) {
            <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">This chart is frozen and has been sent to the kitchen.</p>
          } @else if (raising()) {
            <div class="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 flex flex-col gap-3">
              <p class="text-sm font-semibold text-slate-800">Raise a query to the dietitian</p>
              <p class="text-xs text-slate-500">To: {{ chart()?.dietitianName ?? 'Dietitian' }}</p>
              <textarea class="input resize-none" rows="3" name="rq" [(ngModel)]="text" placeholder="What does the patient want changed? (food items or cost category)"></textarea>
              <div class="flex justify-end gap-2">
                <button type="button" class="btn-outline" (click)="raising.set(false); text = ''">Cancel</button>
                <button type="button" class="btn-primary" [disabled]="!text.trim() || busy()" (click)="raise()">Send query</button>
              </div>
            </div>
          } @else {
            <label class="flex items-start gap-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 cursor-pointer">
              <input type="checkbox" class="mt-0.5 w-4 h-4 accent-emerald-600" name="agree" [(ngModel)]="agreed" />
              @if (isNpo()) { <span>I have read the NPO instruction and informed the patient. No food or oral fluids will be given.</span> }
              @else { <span>I have confirmed the food items and the <b>{{ chart()?.division ?? '' }}</b> category with the patient, and the patient agrees.</span> }
            </label>
          }
          @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
        </div>

        @if (!raising() && !frozenView()) {
          <div class="px-6 py-4 border-t border-slate-100 flex gap-3 justify-end shrink-0">
            @if (!isNpo()) { <button type="button" class="btn-outline" (click)="raising.set(true)">Raise query</button> }
            <button type="button" class="btn-primary" [disabled]="!agreed || busy()" (click)="confirm()">{{ isNpo() ? 'Acknowledge' : 'Confirm' }}</button>
          </div>
        }
      </div>
    </div>
  }`
})
export class ConfirmationComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);
  private ask = inject(ConfirmService);

  patient = input<string>();   // ?patient=12 (from the dashboard)
  patients = signal<Patient[]>([]);
  foods = signal<Food[]>([]);
  foodsLoaded = signal(false);
  q = signal('');
  active = signal<Patient | null>(null);
  chart = signal<Chart | null>(null);
  private handled = '';
  agreed = false; text = '';
  raising = signal(false); busy = signal(false); error = signal(''); loadError = signal('');

  list = computed(() => {
    const s = this.q().trim().toLowerCase();
    return this.patients().filter(p => needsNurse(p) || isFreezed(p)).filter(p => !s || [p.name, p.uhid, p.ipNo].some(v => v.toLowerCase().includes(s)));
  });
  isNpo = computed(() => this.active()?.order?.mode === 'Npo');
  frozenView = computed(() => { const p = this.active(); return !!p && isFreezed(p); });
  preview = computed(() => { const c = this.chart(); return c ? chartToPreview(c, this.foods()) : null; });

  constructor() {
    this.api.foods().subscribe({
      next: f => { this.foods.set(f); this.foodsLoaded.set(true); },
      error: e => { this.foodsLoaded.set(true); this.loadError.set(errMsg(e, 'Could not load food catalogue.')); }
    });
    effect(() => { this.poll.tick(); untracked(() => this.api.patients().subscribe(p => this.patients.set(p))); });
    // opened from the dashboard
    effect(() => {
      const id = this.patient(); const ps = this.patients();
      if (id && id !== this.handled && !untracked(() => this.active())) {
        const p = ps.find(x => String(x.id) === id && needsNurse(x));
        if (p) { this.handled = id; untracked(() => this.openPatient(p)); }
      }
    });
  }

  openPatient(p: Patient) {
    this.active.set(p); this.chart.set(null); this.agreed = false; this.text = ''; this.error.set(''); this.raising.set(false);
    this.api.chart(p.order!.orderId).subscribe({ next: c => this.chart.set(c), error: e => this.error.set(errMsg(e)) });
  }
  close() { this.active.set(null); void this.router.navigate([], { queryParams: { patient: null }, replaceUrl: true }); }

  private done() { this.busy.set(false); this.close(); this.poll.refreshNow(); this.api.patients().subscribe(p => this.patients.set(p)); }

  async confirm() {
    const p = this.active(); if (!p?.order) return;
    if (!(await this.ask.ask(this.isNpo() ? { title: 'Acknowledge NPO instruction?', confirmText: 'Acknowledge' } : { title: 'Confirm diet plan?', message: `${p.name} has agreed to this chart.`, confirmText: 'Confirm' }))) return;
    this.busy.set(true); this.error.set('');
    const call = this.isNpo() ? this.api.ackNpo(p.order.orderId) : this.api.confirm(p.order.orderId, true);
    call.subscribe({ next: () => this.done(), error: e => { this.busy.set(false); this.error.set(errMsg(e)); } });
  }

  async raise() {
    const p = this.active(); if (!p?.order || !this.text.trim()) return;
    if (!(await this.ask.ask({ title: 'Send query to the dietitian?', message: 'The chart will be marked as declined by the patient.', confirmText: 'Send query' }))) return;
    this.busy.set(true); this.error.set('');
    this.api.confirm(p.order.orderId, false, this.text).subscribe({ next: () => this.done(), error: e => { this.busy.set(false); this.error.set(errMsg(e)); } });
  }
}
