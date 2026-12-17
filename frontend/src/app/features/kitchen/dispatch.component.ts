import { Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';
import { download, makePdf, makeXls } from '../../core/export';
import { LogisticsBase } from '../logistics/logistics-base';
import { WardReport, stageAtLeast, wardReports } from '../logistics/production';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';
import { WardReportComponent } from '../logistics/ward-report.component';

@Component({
  selector: 'app-dispatch',
  imports: [SlotTabsComponent, WardReportComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div><h1 class="text-2xl font-bold text-slate-900">Dispatch Report</h1><p class="text-sm text-slate-500 mt-0.5">{{ today }} · bulk food to be delivered to each department and ward</p></div>
      <div class="flex items-center gap-3">
        <button type="button" class="btn-outline" [disabled]="!hasPrepared()" (click)="pdf()">Download PDF</button>
        <button type="button" class="btn-outline" [disabled]="!hasPrepared()" (click)="xls()">Download Excel</button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <app-slot-tabs [slots]="slots()" [(value)]="slot" [marks]="pendingMarks()" markTitle="Not prepared yet" />
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
        <div class="flex items-center gap-3 text-sm">
          @if (hasPrepared()) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Prepared at {{ prepAt() ? time(prepAt()!) : '' }}</span>
            <span class="text-slate-500">{{ deliveredN() }} of {{ preparedWards().length }} wards delivered</span> }
          @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Not prepared yet</span>
            <span class="text-slate-400">Mark the meal prepared in Meal Production to release this report.</span> }
        </div>
        @if (hasPrepared()) {
          <div class="flex items-center gap-3 flex-wrap">
            <span class="text-xs text-slate-400">Transport team · Delivery to ward</span>
            @if (hasRevised()) {
              <span class="chip bg-amber-50 text-amber-700 border-amber-200">Revised</span>
            }
            @if (slotHasOral()) {
              @if (slotSensoryApproved()) {
                <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Sensory approved</span>
              } @else {
                <span class="chip bg-amber-50 text-amber-700 border-amber-200">Awaiting sensory approval</span>
              }
            }
          @if (dispatchedLines(slot()).length > 0) {
            @if (acknowledged(slot())) {
              <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Acknowledged by Transport team</span>
            } @else {
              <span class="chip bg-amber-50 text-amber-700 border-amber-200">Awaiting acknowledgement</span>
            }
          }
          <button type="button" class="btn-primary" [disabled]="!hasTodo() || awaitingSensory() || busy()" [title]="awaitingSensory() ? 'Awaiting sensory approval for this meal.' : ''" (click)="confirm.set(true)">{{ hasTodo() ? 'Send to Transport' : 'Sent to transport' }}</button>
        </div>
        }
      </div>
      @if (error()) { <p class="px-6 py-2 text-sm text-red-600">{{ error() }}</p> }
      <app-ward-report [rows]="preparedWards()" [empty]="loaded() ? 'No wards have a ' + slot() + ' meal today.' : 'Loading…'" />
    </div>
    @if (toast()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 w-fit">{{ toast() }}</p> }
  </div>

  @if (confirm()) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="confirm.set(false)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 flex flex-col gap-4 fade-in" (click)="$event.stopPropagation()">
        <p class="text-lg font-bold text-slate-900">Send dispatch report to Transport?</p>
        <p class="text-sm text-slate-600">The {{ slot() }} dispatch report ({{ todoWards().length }} {{ todoWards().length === 1 ? 'ward' : 'wards' }}) will be sent to the Transport team for delivery. This cannot be undone.</p>
        <div class="flex justify-end gap-3">
          <button type="button" class="btn-outline" (click)="confirm.set(false)">Cancel</button>
          <button type="button" class="btn-primary" [disabled]="busy()" (click)="send()">Confirm &amp; send</button>
        </div>
      </div>
    </div>
  }`
})
export class DispatchComponent extends LogisticsBase {
  private auth = inject(AuthService);
  confirm = signal(false);
  private approvedSlots = signal<string[]>([]);

  override load() {
    super.load();
    this.api.sensory().subscribe({ next: d => this.approvedSlots.set(d.meals.filter(m => m.approved).map(m => m.slot)), error: () => {} });
  }

  preparedWards = computed(() => wardReports(this.slotLines().filter(l => stageAtLeast(l, 'Prepared'))));
  hasPrepared = computed(() => this.preparedWards().length > 0);
  todoWards = computed(() => this.preparedWards().filter(w => w.preparedOnly.length > 0));
  slotHasOral = computed(() => this.slotLines().some(l => stageAtLeast(l, 'Prepared') && l.mode === 'Oral'));
  slotSensoryApproved = computed(() => this.approvedSlots().includes(this.slot()));
  hasTodo = computed(() => this.todoWards().length > 0);
  awaitingSensory = computed(() => this.hasTodo() && this.slotHasOral() && !this.slotSensoryApproved());
  canSend = computed(() => this.hasTodo() && !this.awaitingSensory());
  hasRevised = computed(() => this.preparedWards().some(w => w.revised));
  prepAt = computed(() => this.firstTime(this.slot(), 'preparedAtUtc'));
  sentAt = computed(() => this.firstTime(this.slot(), 'dispatchedAtUtc'));
  deliveredN = computed(() => this.preparedWards().filter(w => !!w.deliveredAtUtc).length);
  pendingMarks = computed(() => Object.fromEntries(this.slots().map(s => [s, this.hasMeals(s) && !this.prepared(s)])));

  send() {
    const todo = this.todoWards();
    if (todo.length === 0) { this.confirm.set(false); return; }
    this.busy.set(true); this.error.set('');
    forkJoin(todo.map(w => this.api.dispatch(w.wardId, w.preparedOnly))).subscribe({
      next: () => { this.busy.set(false); this.confirm.set(false); this.say('Dispatch report sent to the Transport team'); this.load(); },
      error: e => { this.busy.set(false); this.confirm.set(false); this.error.set(errMsg(e)); }
    });
  }

  private head = () => ({
    title: `Dispatch Report - ${this.slot()}`,
    sub: `${new Date().toLocaleDateString('en-GB')} | Serving time ${this.mealTime(this.slot())} | Prepared at ${this.prepAt() ? this.time(this.prepAt()!) : '-'} | Kitchen: ${this.auth.user()?.fullName ?? ''}`,
    base: `dispatch-${this.slot().toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}`
  });
  private status = (w: WardReport) => w.deliveredAtUtc ? `Delivered ${this.time(w.deliveredAtUtc)}` : 'Not delivered';
  private items = (w: WardReport) => w.items.map(i => `${i.item} × ${this.fmt(i.qty)}`).join('\n');
  private ids = (w: WardReport) => w.items.map(i => i.id).join('\n');

  pdf() {
    const h = this.head();
    download(`${h.base}.pdf`, makePdf(h.title, h.sub, ['Department', 'Ward', 'Food ID', 'Food items & quantity', 'Received by (sign)'],
      this.preparedWards().map(w => [w.dept, w.ward, this.ids(w), this.items(w), '']), [14, 10, 12, 44, 20]), 'application/pdf');
    this.say('Dispatch report downloaded (PDF)');
  }
  xls() {
    const h = this.head();
    download(`${h.base}.xls`, makeXls(`${h.title} - ${h.sub}`, ['Department', 'Ward', 'Food ID', 'Food items & quantity', 'Action'],
      this.preparedWards().map(w => [w.dept, w.ward, this.ids(w), this.items(w), this.status(w)])), 'application/vnd.ms-excel');
    this.say('Dispatch report downloaded (Excel)');
  }
}
