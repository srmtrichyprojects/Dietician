import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errMsg } from '../../core/auth.interceptor';
import { slotKey } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';
import { LogisticsBase } from '../logistics/logistics-base';
import { consolidate, stageAtLeast } from '../logistics/production';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';

@Component({
  selector: 'app-production',
  imports: [FormsModule, SlotTabsComponent, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div><h1 class="text-2xl font-bold text-slate-900">Meal Production</h1><p class="text-sm text-slate-500 mt-0.5">{{ today }} · consolidated food items with the dietitian's cooking instructions</p></div>
      <input class="input w-72" name="q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search food item or ID…" aria-label="Search" />
    </div>

    <div class="card overflow-hidden">
      <app-slot-tabs [slots]="slots()" [(value)]="slot" [marks]="pendingMarks()" markTitle="Not prepared yet" />

      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
        <div class="flex items-center gap-6 text-sm">
          <div><p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Serving time</p><p class="font-semibold text-slate-800 tabular-nums">{{ mealTime(slot()) }}</p></div>
          <div><p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Patients</p><p class="font-semibold text-slate-800">{{ patientsN() }}</p></div>
          <div><p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Food items</p><p class="font-semibold text-slate-800">{{ all().length }}</p></div>
          <div><p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Wards</p><p class="font-semibold text-slate-800">{{ wards().length }}</p></div>
          @if (slotHasRevised()) { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Revised</span> }
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <button type="button" class="btn-outline" [disabled]="slotMeals().length === 0 || sensoryRequested() || busy()" (click)="requestSensory()">{{ sensoryRequested() ? 'Sensory requested' : 'Request sensory' }}</button>
          @if (isPrepared()) {
            <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Prepared at {{ firstPrepared() ? time(firstPrepared()!) : '' }}</span>
            <button type="button" class="btn-primary" disabled>Prepared</button>
          } @else {
            <button type="button" class="btn-primary" [disabled]="slotMeals().length === 0 || !allTicked()" [title]="allTicked() ? '' : 'Tick every food item as prepared first'" (click)="confirm.set(true)">Mark as prepared</button>
          }
        </div>
      </div>
      @if (error()) { <p class="px-6 py-2 text-sm text-red-600">{{ error() }}</p> }

      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full" style="min-width:980px">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th w-8"></th><th class="th">Food Item ID</th><th class="th">Food Item</th><th class="th">Quantity</th><th class="th">Cooking Instructions</th>
            <th class="th"><input type="checkbox" class="accent-emerald-600" aria-label="Select all" [checked]="allTicked()" [disabled]="isPrepared()" (change)="toggleAll($any($event.target).checked)" /></th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (r of rows(); track r.key) {
              <tr (click)="open.set(open() === r.key ? null : r.key)" class="hover:bg-slate-50 transition-colors cursor-pointer align-top" [class.bg-amber-50]="r.revised">
                <td class="pl-4 py-3.5 text-slate-400"><span class="inline-flex transition-transform" [style.transform]="open() === r.key ? 'rotate(-90deg)' : 'rotate(180deg)'"><app-icon name="back" size="w-4 h-4" /></span></td>
                <td class="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{{ r.id }}</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ r.item }} @if (r.revised) { <span class="chip bg-amber-50 text-amber-700 border-amber-200 ml-2">Revised</span> }</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 tabular-nums whitespace-nowrap">{{ fmt(r.total) }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 max-w-[360px]">{{ r.instruction || '-' }}</td>
                <td class="px-4 py-3.5" (click)="$event.stopPropagation()"><input type="checkbox" class="accent-emerald-600" [attr.aria-label]="'Prepared ' + r.item" [checked]="ticked(r.key)" [disabled]="isPrepared() || !isPendingRow(r.key)" (change)="toggle(r.key)" /></td>
              </tr>
              @if (open() === r.key) {
                <tr class="bg-emerald-50/30">
                  <td></td>
                  <td colspan="5" class="px-4 py-3">
                    <p class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Ward-wise quantity</p>
                    <table class="text-xs border border-slate-200 rounded-xl overflow-hidden bg-white">
                      <thead class="bg-slate-50"><tr><th class="text-left px-4 py-2 font-semibold text-slate-500">Department</th><th class="text-left px-4 py-2 font-semibold text-slate-500">Ward</th><th class="text-left px-4 py-2 font-semibold text-slate-500">Quantity</th></tr></thead>
                      <tbody class="divide-y divide-slate-100">
                        @for (w of r.wards; track w.ward) { <tr><td class="px-4 py-2 text-slate-700">{{ w.dept }}</td><td class="px-4 py-2 text-slate-700">{{ w.ward }}</td><td class="px-4 py-2 font-semibold text-slate-800">{{ fmt(w.qty) }}</td></tr> }
                      </tbody>
                    </table>
                  </td>
                </tr>
              }
            } @empty {
              <tr><td colspan="6" class="py-12 text-center text-slate-400 text-sm">{{ q() ? 'No food items match your search.' : (loaded() ? 'No patients have a ' + slot() + ' meal prescribed today.' : 'Loading…') }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>

  @if (confirm()) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="confirm.set(false)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 flex flex-col gap-4 fade-in" (click)="$event.stopPropagation()">
        <p class="text-lg font-bold text-slate-900">Confirm prepared</p>
        <p class="text-sm text-slate-600">Mark <b class="text-slate-900">{{ slot() }}</b> as prepared? All {{ all().length }} food items will move to the Dispatch Report.</p>
        <div class="flex justify-end gap-3">
          <button type="button" class="btn-outline" (click)="confirm.set(false)">Cancel</button>
          <button type="button" class="btn-primary" [disabled]="busy()" (click)="prepare()">Confirm</button>
        </div>
      </div>
    </div>
  }`
})
export class ProductionComponent extends LogisticsBase {
  q = signal('');
  open = signal<string | null>(null);
  confirm = signal(false);
  private checked = signal<Record<string, string[]>>({});

  constructor() { super(); this.loadSensory(); }

  // sensory check requested for today's meals (key = slot label)
  private requested = signal<string[]>([]);
  sensoryRequested = computed(() => this.requested().includes(this.slot()));
  private loadSensory() { this.api.sensory().subscribe({ next: d => this.requested.set(d.meals.filter(m => m.requested).map(m => m.slot)), error: () => {} }); }
  requestSensory() {
    const m = this.slotMeals()[0]; if (!m) return;
    this.busy.set(true); this.error.set('');
    this.api.requestSensory(slotKey(this.slot())).subscribe({
      next: () => { this.busy.set(false); this.loadSensory(); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  all = computed(() => consolidate(this.slotLines()));
  rows = computed(() => { const s = this.q().trim().toLowerCase(); return this.all().filter(r => !s || r.item.toLowerCase().includes(s) || r.id.toLowerCase().includes(s)); });
  patientsN = computed(() => new Set(this.slotLines().map(l => l.patientId)).size);
  isPrepared = computed(() => this.slotMeals().length > 0 && this.slotMeals().every(m => stageAtLeast(m, 'Prepared')));
  slotHasRevised = computed(() => this.slotLines().some(l => !!l.isRevised));
  firstPrepared = computed(() => this.firstTime(this.slot(), 'preparedAtUtc'));
  pendingMarks = computed(() => Object.fromEntries(this.slots().map(s => [s, this.hasMeals(s) && !this.prepared(s)])));

  pendingKeys = computed(() => new Set(consolidate(this.slotLines().filter(l => l.stage === 'Pending')).map(r => r.key)));
  isPendingRow = (k: string) => this.pendingKeys().has(k);
  ticked = (k: string) => this.isPrepared() || !this.isPendingRow(k) || (this.checked()[this.slot()] ?? []).includes(k);
  allTicked = computed(() => this.all().length > 0 && (this.isPrepared() || (this.pendingKeys().size > 0 && [...this.pendingKeys()].every(k => (this.checked()[this.slot()] ?? []).includes(k)))));
  toggle(k: string) {
    if (!this.isPendingRow(k)) return;
    this.checked.update(c => { const cur = c[this.slot()] ?? []; return { ...c, [this.slot()]: cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k] }; });
  }
  toggleAll(on: boolean) { this.checked.update(c => ({ ...c, [this.slot()]: on ? [...this.pendingKeys()] : [] })); }

  prepare() {
    const ids = this.slotMeals().filter(m => m.stage === 'Pending').map(m => m.mealId);
    if (ids.length === 0) { this.confirm.set(false); return; }
    this.busy.set(true); this.error.set('');
    this.api.prepare(ids).subscribe({
      next: () => { this.busy.set(false); this.confirm.set(false); this.load(); this.poll.refreshNow(); },
      error: e => { this.busy.set(false); this.confirm.set(false); this.error.set(errMsg(e)); }
    });
  }
}
