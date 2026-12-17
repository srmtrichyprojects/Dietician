import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { fmtQty } from '../../core/export';
import { KitchenHistoryRow } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { isoToDisp } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';

/** Kitchen history: one tab per meal session, one row per date. View = the foods prepared that day with the dietitian's cooking instruction. */
@Component({
  selector: 'app-kitchen-history',
  imports: [FormsModule, SlotTabsComponent, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div><h1 class="text-2xl font-bold text-slate-900">History</h1><p class="text-sm text-slate-500 mt-0.5">Meals prepared, when they went to transport and who acknowledged them</p></div>
      <div class="flex items-end gap-3">
        <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">From</span><input class="input" type="date" name="from" [ngModel]="from()" (ngModelChange)="from.set($event); reload()" /></label>
        <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">To</span><input class="input" type="date" name="to" [ngModel]="to()" (ngModelChange)="to.set($event); reload()" /></label>
      </div>
    </div>

    <div class="card overflow-hidden">
      <app-slot-tabs [slots]="slots" [(value)]="slot" />
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Date</th><th class="th">Prepared at</th><th class="th">Sensory approved at</th><th class="th">Sent to transport at</th><th class="th">Acknowledged at</th><th class="th">View</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (r of slotRows(); track r.date) {
              <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ disp(r.date) }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.preparedAtUtc ? time(r.preparedAtUtc) : '-' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.sensoryApprovedAtUtc ? time(r.sensoryApprovedAtUtc) : '-' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.sentToTransportAtUtc ? time(r.sentToTransportAtUtc) : '-' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.acknowledgedAtUtc ? time(r.acknowledgedAtUtc) : '-' }}</td>
                <td class="px-4 py-3.5"><button type="button" class="btn-outline py-1 px-3 text-xs" (click)="open.set(r)">View</button></td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No ' + slot() + ' meals prepared in this period.' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>

  @if (open(); as r) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="open.set(null)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-3xl flex flex-col overflow-hidden fade-in" style="max-height:88vh" (click)="$event.stopPropagation()">
        <div class="flex items-start justify-between px-6 py-4 border-b border-slate-100">
          <div><p class="font-bold text-slate-900">{{ r.slot }} · {{ disp(r.date) }}</p><p class="text-xs text-slate-400 mt-0.5">Foods prepared with the dietitian's cooking instructions</p></div>
          <button type="button" class="text-slate-400 hover:text-slate-600" aria-label="Close" (click)="open.set(null)"><app-icon name="x" /></button>
        </div>
        <div class="px-6 py-5 overflow-y-auto">
          <table class="w-full text-sm border border-slate-200 rounded-xl overflow-hidden">
            <thead class="bg-slate-50"><tr><th class="th">Food Item ID</th><th class="th">Food Item</th><th class="th">Quantity</th><th class="th">Cooking Instruction</th></tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (f of r.foods; track $index) {
                <tr class="align-top">
                  <td class="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">{{ f.foodCode }}</td>
                  <td class="px-4 py-2.5 font-semibold text-slate-800">{{ f.foodName }}</td>
                  <td class="px-4 py-2.5 text-slate-700 tabular-nums">{{ fmt(f.quantity) }}</td>
                  <td class="px-4 py-2.5 text-slate-700">{{ f.instruction || '-' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">No food items on record.</td></tr>
              }
            </tbody>
          </table>
        </div>
        <div class="px-6 py-4 border-t border-slate-100 flex justify-end"><button type="button" class="btn-primary" (click)="open.set(null)">Close</button></div>
      </div>
    </div>
  }`
})
export class KitchenHistoryComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  slots = ['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime'];
  slot = signal('Breakfast');
  rows = signal<KitchenHistoryRow[]>([]);
  loaded = signal(false);
  open = signal<KitchenHistoryRow | null>(null);
  from = signal(''); to = signal('');
  disp = isoToDisp; fmt = fmtQty;
  time = (utc: string) => new Date(utc).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  slotRows = computed(() => this.rows().filter(r => r.slot === this.slot()));

  constructor() { effect(() => { this.poll.tick(); untracked(() => this.reload()); }); }

  reload() {
    this.api.kitchenHistory(this.from() || undefined, this.to() || undefined).subscribe({ next: r => { this.rows.set(r); this.loaded.set(true); }, error: () => this.loaded.set(true) });
  }
}
