import { Component, input, output } from '@angular/core';
import { Patient } from '../../core/models';
import { modeLabel } from '../../core/util';

/** Patients whose chart is waiting for the nurse: Oral → confirm with the patient (or Declined), NPO → acknowledge. */
export const needsNurse = (p: Patient) => {
  const o = p.order; if (!o) return false;
  if (o.mode === 'Oral') return o.chartPrescribed && !o.frozen && (o.confirmation === 'Pending' || o.confirmation === 'Declined');
  if (o.mode === 'Npo') return o.chartPrescribed && !o.npoAcknowledged;
  return false;
};

/** Today's chart is frozen and sent to the kitchen. */
export const isFreezed = (p: Patient) => { const o = p.order; return !!o && o.frozen && o.mode !== 'Npo' && o.status === 'Freezed'; };

@Component({
  selector: 'app-confirm-list',
  template: `
  @if (patients().length === 0) {
    <p class="py-12 text-center text-slate-400 text-sm">No patients to show.</p>
  } @else {
    <div class="overflow-x-auto overflow-y-hidden">
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">Department</th><th class="th">Ward</th><th class="th">Bed No.</th><th class="th">Diet Type</th><th class="th">Status</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (p of patients(); track p.id) {
            <tr (click)="open.emit(p)" class="hover:bg-slate-50 transition-colors cursor-pointer">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ p.name }}</p><p class="text-xs font-mono text-slate-500">{{ p.uhid }}</p></td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.department }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.ward }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.bed }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ mode(p) }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (isFreezed(p)) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Freezed</span> }
                @else if (p.order?.confirmation === 'Declined') { <span class="chip bg-red-50 text-red-700 border-red-200">Queried</span> }
                @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">{{ p.order?.mode === 'Npo' ? 'Yet to acknowledge' : 'Pending' }}</span> }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  }`
})
export class ConfirmListComponent {
  patients = input.required<Patient[]>();
  open = output<Patient>();
  isFreezed = isFreezed;
  mode = (p: Patient) => p.order ? `${modeLabel(p.order.mode)} · ${p.order.dietName ?? p.order.subType ?? ''}` : '—';
}

