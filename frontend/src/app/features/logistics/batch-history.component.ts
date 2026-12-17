import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { download, fmtQty } from '../../core/export';
import { Batch } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { isoToDisp } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';
import { SlotTabsComponent } from './slot-tabs.component';

/** History of meal batches. Kitchen: what was prepared and how delivery went. Transport: dispatch reports received and delivered. */
@Component({
  selector: 'app-batch-history',
  imports: [FormsModule, SlotTabsComponent, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div><h1 class="text-2xl font-bold text-slate-900">History</h1><p class="text-sm text-slate-500 mt-0.5">{{ kind() === 'kitchen' ? 'Meals prepared and how their delivery went' : 'Dispatch reports received and delivered to the wards' }}</p></div>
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
            <th class="th">Date</th>
            <th class="th">{{ kind() === 'kitchen' ? 'Prepared at' : 'Report received at' }}</th>
            <th class="th">Acknowledged at</th>
            <th class="th">Total food quantity</th>
            <th class="th">Wards delivered</th>
            <th class="th">Wards signed by nurse</th>
            <th class="th">View</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (b of slotRows(); track b.date) {
              <tr class="hover:bg-slate-50 transition-colors cursor-pointer" (click)="open.set(b)">
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ disp(b.date) }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ stamp(b) }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ b.acknowledgedAtUtc ? time(b.acknowledgedAtUtc) : '-' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 tabular-nums whitespace-nowrap">{{ fmt(b.totalQuantity) }}</td>
                <td class="px-4 py-3.5 text-sm"><span class="chip" [class]="done(b) === b.wards.length ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ done(b) }}/{{ b.wards.length }}</span></td>
                <td class="px-4 py-3.5 text-sm text-slate-600">{{ signed(b) }}/{{ b.wards.length }}</td>
                <td class="px-4 py-3.5"><button type="button" class="btn-outline py-1 px-3 text-xs" (click)="$event.stopPropagation(); open.set(b)">View</button></td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No ' + slot() + ' records in this period.' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>

  @if (open(); as b) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="open.set(null)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col overflow-hidden fade-in" style="max-height:88vh" (click)="$event.stopPropagation()">
        <div class="flex items-start justify-between px-6 py-4 border-b border-slate-100">
          <div><p class="font-bold text-slate-900">{{ b.slot }} · {{ disp(b.date) }}</p><p class="text-xs text-slate-400 mt-0.5">{{ b.patients }} patients · {{ stamp(b) }}</p></div>
          <button type="button" class="text-slate-400 hover:text-slate-600" aria-label="Close" (click)="open.set(null)"><app-icon name="x" /></button>
        </div>
        <div class="px-6 py-5 overflow-y-auto">
          <table class="w-full text-sm border border-slate-200 rounded-xl overflow-hidden">
            <thead class="bg-slate-50"><tr><th class="th">Department</th><th class="th">Ward</th><th class="th">Patients</th><th class="th">Delivered</th><th class="th">Received by</th></tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (w of b.wards; track w.ward) {
                <tr class="align-top">
                  <td class="px-4 py-2.5 text-slate-700">{{ w.department }}</td><td class="px-4 py-2.5 font-semibold text-slate-800">{{ w.ward }}</td><td class="px-4 py-2.5 text-slate-600">{{ w.patients }}</td>
                  <td class="px-4 py-2.5 text-slate-600">{{ w.deliveredAtUtc ? time(w.deliveredAtUtc) : 'Not delivered' }}</td>
                  <td class="px-4 py-2.5 text-slate-600">{{ w.receivedAtUtc ? ((w.receivedBy ?? 'Ward nurse') + ' · ' + time(w.receivedAtUtc)) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="px-6 py-4 border-t border-slate-100 flex justify-between">
          <button type="button" class="btn-outline" (click)="save(b)">Download</button>
          <button type="button" class="btn-primary" (click)="open.set(null)">Close</button>
        </div>
      </div>
    </div>
  }`
})
export class BatchHistoryComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  kind = input<'kitchen' | 'transport'>('kitchen');
  slots = ['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime'];
  slot = signal('Breakfast');
  rows = signal<Batch[]>([]);
  loaded = signal(false);
  open = signal<Batch | null>(null);
  from = signal(''); to = signal('');
  disp = isoToDisp; fmt = fmtQty;
  time = (utc: string) => new Date(utc).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  slotRows = computed(() => this.rows().filter(r => r.slot === this.slot()));

  constructor() { effect(() => { this.poll.tick(); this.kind(); untracked(() => this.reload()); }); }

  reload() {
    this.api.batches(this.kind(), this.from() || undefined, this.to() || undefined).subscribe({ next: r => { this.rows.set(r); this.loaded.set(true); }, error: () => this.loaded.set(true) });
  }

  stamp(b: Batch) { const t = this.kind() === 'kitchen' ? b.preparedAtUtc : b.dispatchedAtUtc; return t ? this.time(t) : '-'; }
  done(b: Batch) { return b.wards.filter(w => !!w.deliveredAtUtc).length; }
  signed(b: Batch) { return b.wards.filter(w => !!w.receivedAtUtc).length; }

  save(b: Batch) {
    const t = [`${this.kind() === 'kitchen' ? 'KITCHEN BATCH' : 'DISPATCH REPORT'} - ${b.slot} - ${isoToDisp(b.date)}`, `Patients: ${b.patients}`, `Time: ${this.stamp(b)}`, ''];
    for (const w of b.wards) t.push(`${w.department} / ${w.ward} (${w.patients} patients): delivered ${w.deliveredAtUtc ? this.time(w.deliveredAtUtc) : 'no'}; received by ${w.receivedAtUtc ? `${w.receivedBy ?? 'ward nurse'} ${this.time(w.receivedAtUtc)}` : '-'}`);
    download(`${this.kind()}-${b.slot.toLowerCase().replace(/\s+/g, '-')}-${b.date}.txt`, t.join('\n'), 'text/plain');
  }
}
