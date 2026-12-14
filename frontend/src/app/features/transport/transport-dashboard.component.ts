import { Component, computed, signal } from '@angular/core';
import { WardReport } from '../logistics/production';
import { WardReportComponent } from '../logistics/ward-report.component';
import { TransportBase } from './transport-base';

@Component({
  selector: 'app-transport-dashboard',
  imports: [WardReportComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div><h1 class="text-2xl font-bold text-slate-900">Dashboard</h1><p class="text-sm text-slate-500 mt-0.5">{{ today }}</p></div>
    <div class="grid grid-cols-3 gap-4">
      <div class="rounded-2xl p-6 border bg-emerald-50 border-emerald-100"><p class="text-sm font-medium text-emerald-700">Reports received</p><p class="text-4xl font-bold text-slate-900 mt-2">{{ receivedSlots().length }} / {{ activeSlots() }}</p><p class="text-xs text-emerald-700 mt-1">dispatch reports from the kitchen</p></div>
      <div class="rounded-2xl p-6 border bg-white border-slate-200"><p class="text-sm font-medium text-slate-500">Wards delivered</p><p class="text-4xl font-bold text-slate-900 mt-2">{{ done() }} / {{ total() }}</p><p class="text-xs text-slate-500 mt-1">across received reports</p></div>
      <div class="rounded-2xl p-6 border bg-amber-50 border-amber-100"><p class="text-sm font-medium text-amber-700">Pending wards</p><p class="text-4xl font-bold text-slate-900 mt-2">{{ total() - done() }}</p><p class="text-xs text-amber-700 mt-1">still to be delivered</p></div>
    </div>
    <div class="rounded-2xl p-6 border bg-white border-slate-200">
      <p class="text-sm font-medium text-slate-500 mb-3">Meal times</p>
      <div class="flex flex-wrap gap-2">
        @for (s of slots(); track s) {
          <button type="button" [disabled]="!received(s)" (click)="sel.set(s)" [attr.aria-pressed]="s === dashSlot()" [title]="received(s) ? '' : 'Awaiting kitchen'"
            class="px-3 py-1.5 rounded-xl text-sm font-semibold border transition-colors"
            [class]="s === dashSlot() ? 'bg-emerald-600 text-white border-emerald-600' : received(s) ? 'text-slate-600 border-slate-200 hover:bg-slate-50' : 'text-slate-300 border-slate-100 cursor-not-allowed'">{{ s }}</button>
        }
      </div>
    </div>
    <div class="card overflow-hidden">
      <div class="px-6 py-4 border-b border-slate-100">
        <h2 class="font-semibold text-slate-800">{{ dashSlot() }} · dispatch report</h2>
        <p class="text-xs text-slate-400 mt-0.5">{{ received(dashSlot()) ? 'Serving time ' + mealTime(dashSlot()) + ' · received at ' + (recvAt(dashSlot()) ? time(recvAt(dashSlot())!) : '') + ' · ' + deliveredIn(dashSlot()) + ' of ' + rows().length + ' wards delivered' : 'Awaiting the kitchen' }}</p>
      </div>
      @if (error()) { <p class="px-6 py-2 text-sm text-red-600">{{ error() }}</p> }
      <app-ward-report [rows]="rows()" [showReceived]="true" [canDeliver]="true" [deliverDisabled]="!acknowledged(dashSlot())" deliverHint="Acknowledge receipt first" [busy]="busy()" [empty]="loaded() ? 'No dispatch report received for ' + dashSlot() + ' yet.' : 'Loading…'" (deliver)="ask.set($event)" />
    </div>
    @if (toast()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 w-fit">{{ toast() }}</p> }
  </div>

  @if (ask(); as w) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="ask.set(null)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 flex flex-col gap-4 fade-in" (click)="$event.stopPropagation()">
        <p class="text-lg font-bold text-slate-900">Mark as delivered?</p>
        <p class="text-sm text-slate-600">Confirm that the {{ dashSlot() }} meal reached <b class="text-slate-900">{{ w.ward }}</b>. The ward nurses will be asked to sign for it.</p>
        <div class="flex justify-end gap-3">
          <button type="button" class="btn-outline" (click)="ask.set(null)">Cancel</button>
          <button type="button" class="btn-primary" [disabled]="busy()" (click)="deliverWards([w]); ask.set(null)">Confirm delivery</button>
        </div>
      </div>
    </div>
  }`
})
export class TransportDashboardComponent extends TransportBase {
  sel = signal<string | null>(null);
  ask = signal<WardReport | null>(null);
  activeSlots = computed(() => this.slots().filter(s => this.hasMeals(s)).length);
  total = computed(() => this.receivedSlots().reduce((n, s) => n + this.reportOf(s).length, 0));
  done = computed(() => this.receivedSlots().reduce((n, s) => n + this.deliveredIn(s), 0));
  dashSlot = computed(() => this.sel() ?? this.receivedSlots().find(s => this.deliveredIn(s) < this.reportOf(s).length) ?? this.receivedSlots().at(-1) ?? this.slots()[0]);
  rows = computed(() => this.reportOf(this.dashSlot()));
}
