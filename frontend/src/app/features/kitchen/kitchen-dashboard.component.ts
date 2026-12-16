import { Component, computed, signal } from '@angular/core';
import { LogisticsBase } from '../logistics/logistics-base';
import { consolidate, forSlot, mealsOf } from '../logistics/production';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';

@Component({
  selector: 'app-kitchen-dashboard',
  imports: [SlotTabsComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div><h1 class="text-2xl font-bold text-slate-900">Dashboard</h1><p class="text-sm text-slate-500 mt-0.5">{{ today }}</p></div>
    <div class="grid grid-cols-2 gap-4">
      <div class="rounded-2xl p-6 border bg-emerald-50 border-emerald-100">
        <p class="text-sm font-medium text-emerald-700">Meals prepared</p>
        <p class="text-4xl font-bold text-slate-900 mt-2">{{ preparedN() }} / {{ activeSlots().length }}</p>
        <p class="text-xs text-emerald-700 mt-1">meal times marked prepared today</p>
      </div>
      <div class="rounded-2xl p-6 border bg-white border-slate-200">
        <p class="text-sm font-medium text-slate-500">Meals Dispatched</p>
        <p class="text-4xl font-bold text-slate-900 mt-2">{{ dispatchedN() }} / {{ activeSlots().length }}</p>
        <p class="text-xs text-slate-400 mt-1">meal times dispatched today</p>
      </div>
    </div>
    <div class="card overflow-hidden">
      <app-slot-tabs [slots]="slots()" [value]="dashSlot()" (valueChange)="sel.set($event)" />
      <div class="px-6 py-4 border-b border-slate-100">
        <h2 class="font-semibold text-slate-800">{{ dashSlot() }} · food items to prepare</h2>
        <p class="text-xs text-slate-400 mt-0.5">Serving time {{ mealTime(dashSlot()) }} · {{ patientsN() }} patients · {{ rows().length }} food items</p>
      </div>
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200"><th class="th">Food Item ID</th><th class="th">Food Item</th><th class="th">Quantity</th><th class="th">Cooking Instructions</th></tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (r of rows(); track r.key) {
              <tr class="hover:bg-slate-50 transition-colors align-top" [class.bg-amber-50]="r.revised">
                <td class="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{{ r.id }}</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ r.item }} @if (r.revised) { <span class="chip bg-amber-50 text-amber-700 border-amber-200 ml-2">Revised</span> }</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 tabular-nums whitespace-nowrap">{{ fmt(r.total) }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 max-w-[360px]">{{ r.instruction || '-' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="py-12 text-center text-slate-400 text-sm">{{ loaded() ? 'No patients have a ' + dashSlot() + ' meal prescribed today.' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>`
})
export class KitchenDashboardComponent extends LogisticsBase {
  sel = signal<string | null>(null);
  activeSlots = computed(() => this.slots().filter(s => this.hasMeals(s)));
  preparedN = computed(() => this.activeSlots().filter(s => this.prepared(s)).length);
  dispatchedN = computed(() => this.activeSlots().filter(s => this.dispatched(s)).length);
  dashSlot = computed(() => this.sel() ?? this.activeSlots().find(s => !this.prepared(s)) ?? this.activeSlots().at(-1) ?? this.slots()[0]);
  private dl = computed(() => forSlot(this.lines(), this.dashSlot()));
  rows = computed(() => consolidate(this.dl()));
  patientsN = computed(() => new Set(this.dl().map(l => l.patientId)).size);
}
