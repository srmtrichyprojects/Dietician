import { Component, computed, input, output } from '@angular/core';
import { Patient } from '../../core/models';
import { WF_CHIP, WF_LABEL, WF_RANK, modeLabel, wfStatus } from '../../core/util';

/** Patient list used by the Dietitian dashboard and the Diet Planning picker (same columns everywhere). Pending first, Freezed last. */
@Component({
  selector: 'app-diet-table',
  template: `
  <div class="overflow-x-auto overflow-y-hidden">
    <table class="w-full">
      <thead><tr class="bg-slate-50 border-b border-slate-200">
        <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department</th><th class="th">Ward</th><th class="th">Bed No.</th><th class="th">Diet Type</th><th class="th">Status</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">
        @for (p of sorted(); track p.id) {
          <tr (click)="pick.emit(p)" class="hover:bg-slate-50 transition-colors cursor-pointer">
            <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ p.name }}</p><p class="text-xs font-mono text-slate-500">{{ p.uhid }}</p></td>
            <td class="px-4 py-3.5 whitespace-nowrap">
              <button type="button" (click)="$event.stopPropagation(); pick.emit(p)" class="font-mono text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ p.ipNo }}</button>
            </td>
            <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.department }}</td>
            <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.ward }}</td>
            <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.bed }}</td>
            <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ mode(p) }}</td>
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="chip" [class]="chip(p)">{{ label(p) }}</span>
                @if (p.order?.pendingPlanDay; as pd) {
                  <span class="chip bg-amber-50 text-amber-700 border-amber-200">Day {{ pd }} pending</span>
                }
              </div>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="7" class="px-5 py-12 text-center text-sm text-slate-400">{{ empty() }}</td></tr>
        }
      </tbody>
    </table>
  </div>`
})
export class DietTableComponent {
  patients = input.required<Patient[]>();
  empty = input('No patients match the selected filters.');
  pick = output<Patient>();

  sorted = computed(() => [...this.patients()].sort((a, b) => WF_RANK[wfStatus(a.order)] - WF_RANK[wfStatus(b.order)]));
  mode = (p: Patient) => p.order ? `${modeLabel(p.order.mode)} · ${p.order.dietName ?? p.order.subType ?? ''}` : '—';
  label = (p: Patient) => WF_LABEL[wfStatus(p.order)];
  chip = (p: Patient) => WF_CHIP[wfStatus(p.order)];
}
