import { Component, computed, input, output, signal } from '@angular/core';
import { Patient } from '../../core/models';
import { modeLabel, responseClass, slotKey } from '../../core/util';

const SLOTS = ['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime'];
const NPO = 'NPO';

/** "Status Track · All Patients": today's meal-wise delivery and consumption status. Shown as a tab of the Diet Planning page. */
@Component({
  selector: 'app-status-track',
  template: `
  <div class="card overflow-hidden">
    <div class="px-5 pt-4 border-b border-slate-100">
      <h2 class="font-semibold text-slate-900">Status Track · All Patients</h2>
      <p class="text-sm text-slate-400 mt-0.5">Meal-wise delivery and consumption status. Click an IP No to open that patient's detailed status track.</p>
      <div class="flex items-center gap-1 mt-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        @for (t of tabs; track t) {
          <button type="button" (click)="meal.set(t)" class="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors"
            [class]="t === meal() ? 'text-emerald-700 border-emerald-600' : 'text-slate-400 border-transparent hover:text-slate-600'">
            {{ t }}
            <span class="text-[11px] rounded-full px-1.5 py-0.5" [class]="t === meal() ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'">{{ counts()[t] }}</span>
          </button>
        }
      </div>
    </div>
    <div class="hidden md:block overflow-x-auto overflow-y-hidden">
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department</th><th class="th">Ward</th><th class="th">Bed No.</th>
          <th class="th">Food Prescribed</th><th class="th">Current Stage</th><th class="th">Consumed Status</th><th class="th">Nurse Remarks</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (r of rows(); track r.p.id) {
            <tr (click)="open.emit(r.p)" class="hover:bg-slate-50 transition-colors align-top cursor-pointer">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ r.p.name }}</p><p class="text-xs font-mono text-slate-500">{{ r.p.uhid }}</p></td>
              <td class="px-4 py-3.5 whitespace-nowrap"><button type="button" class="font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2" (click)="$event.stopPropagation(); open.emit(r.p)">{{ r.p.ipNo }}</button></td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.p.department }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.p.ward }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ r.p.bed }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-700 min-w-[200px]">{{ r.food }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (r.delivered) { <div class="text-xs font-semibold text-emerald-700">{{ isNpo() ? 'Acknowledged' : 'Delivered' }}</div> }
                @else { <div class="text-xs font-semibold text-slate-400">{{ r.stage }}</div> }
              </td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (isNpo()) { <span class="text-xs text-slate-400">Not applicable</span> }
                @else if (r.response) { <span class="chip" [class]="resp(r.response)">{{ r.response }}</span> }
                @else { <span class="text-xs text-slate-400 italic">Pending</span> }
              </td>
              <td class="px-4 py-3.5 text-sm text-slate-600 min-w-[220px]">{{ r.remarks || '—' }}</td>
            </tr>
          } @empty {
            <tr><td colspan="9" class="py-12 text-center text-sm text-slate-400">{{ isNpo() ? 'No NPO patients.' : 'No patients have a ' + meal() + ' meal planned.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    <div class="md:hidden divide-y divide-slate-100">
      @for (r of rows(); track r.p.id) {
        <div (click)="open.emit(r.p)" class="p-4 flex flex-col gap-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-sm font-semibold text-slate-800">{{ r.p.name }}</p>
              <p class="text-xs font-mono text-slate-500">{{ r.p.uhid }}</p>
            </div>
            <button type="button" class="font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2" (click)="$event.stopPropagation(); open.emit(r.p)">{{ r.p.ipNo }}</button>
          </div>
          <p class="text-xs text-slate-500">{{ r.p.department }} · {{ r.p.ward }} · Bed {{ r.p.bed }}</p>
          <p class="text-sm text-slate-700">{{ r.food }}</p>
          <div class="flex items-center justify-between gap-2 flex-wrap pt-1">
            @if (r.delivered) { <span class="text-xs font-semibold text-emerald-700">{{ isNpo() ? 'Acknowledged' : 'Delivered' }}</span> }
            @else { <span class="text-xs font-semibold text-slate-400">{{ r.stage }}</span> }
            @if (isNpo()) { <span class="text-xs text-slate-400">Not applicable</span> }
            @else if (r.response) { <span class="chip" [class]="resp(r.response)">{{ r.response }}</span> }
            @else { <span class="text-xs text-slate-400 italic">Pending</span> }
          </div>
          @if (r.remarks) { <p class="text-xs text-slate-500">{{ r.remarks }}</p> }
        </div>
      } @empty {
        <div class="py-12 text-center text-sm text-slate-400">{{ isNpo() ? 'No NPO patients.' : 'No patients have a ' + meal() + ' meal planned.' }}</div>
      }
    </div>
  </div>`
})
export class StatusTrackComponent {
  patients = input.required<Patient[]>();
  open = output<Patient>();

  tabs = [...SLOTS, NPO];
  meal = signal(SLOTS[0]);
  resp = responseClass;
  isNpo = computed(() => this.meal() === NPO);

  private all = computed(() => this.tabs.reduce((acc, t) => {
    acc[t] = this.patients().filter(p => p.order?.frozen).flatMap(p => {
      const o = p.order!;
      if (o.currentDay == null) return [];
      if (t === NPO) return o.mode === 'Npo' ? [{ p, food: `Nil by mouth${o.subType ? ' · ' + o.subType : ''}`, stage: 'Not acknowledged', delivered: o.npoAcknowledged, response: null as string | null, remarks: '' }] : [];
      const m = o.meals.find(x => x.day === o.currentDay && slotKey(x.slot) === slotKey(t));
      return m ? [{ p, food: m.food || `${modeLabel(o.mode)}`, stage: m.stage === 'Pending' ? 'Not delivered' : m.stage === 'Prepared' ? 'Prepared' : 'On the way', delivered: m.delivered, response: m.response, remarks: m.reason ?? '' }] : [];
    });
    return acc;
  }, {} as Record<string, { p: Patient; food: string; stage: string; delivered: boolean; response: string | null; remarks: string }[]>));

  rows = computed(() => this.all()[this.meal()]);
  counts = computed(() => Object.fromEntries(this.tabs.map(t => [t, this.all()[t].length])) as Record<string, number>);
}
