import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { MealStatus, Patient } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { responseClass } from '../../core/util';
import { WardSelectComponent } from './ward-select.component';

const MEAL_TABS = ['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime'];

@Component({
  selector: 'app-patient-lookup',
  imports: [FormsModule, WardSelectComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Patient Lookup</h1>
        <p class="text-sm text-slate-500 mt-0.5">Find and manage inpatient diet prescriptions</p>
      </div>
      <div class="flex items-center gap-3">
        <app-ward-select [(value)]="ward" />
        <input class="input w-80 shadow-sm" type="text" placeholder="Search by UHID, IP No or name…" [ngModel]="search()" (ngModelChange)="search.set($event)" name="q" />
      </div>
    </div>

    <div class="card p-6">
      <h2 class="text-lg font-bold text-slate-900">Select a patient</h2>
      <p class="text-sm text-slate-500 mt-1 mb-4">Click any row to open the complete patient profile and diet prescription form.</p>

      <div class="flex items-center gap-1 border-b border-slate-200 mb-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        @for (t of tabs; track t.key) {
          <button type="button" (click)="tab.set(t.key)"
            class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors"
            [class]="t.key === tab() ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">{{ t.label }}</button>
        }
      </div>

      <div class="border border-slate-200 rounded-xl overflow-x-auto overflow-y-hidden">
        <table class="w-full min-w-max">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            @for (c of cols(); track c) { <th class="th">{{ c }}</th> }
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (p of rows(); track p.id) {
              <tr (click)="open(p)" class="cursor-pointer hover:bg-slate-50 transition-colors">
                <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ p.name }}</p><p class="text-xs font-mono text-slate-500">{{ p.uhid }}</p></td>
                <td class="px-4 py-3.5 text-xs font-mono text-slate-600">{{ p.ipNo }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.ward }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.department }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600">{{ p.bed }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 max-w-xs truncate">{{ p.condition }}</td>
                @if (!isMeal()) {
                  <td class="px-4 py-3.5">
                    <span class="chip" [class]="p.prescribed ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-amber-100 text-amber-700 border-amber-200'">
                      {{ p.prescribed ? 'Diet prescribed' : 'Prescription pending' }}</span>
                  </td>
                } @else {
                  @let m = mealOf(p);
                  <td class="px-4 py-3.5 text-sm text-slate-700">{{ p.order?.mode === 'Npo' ? 'NPO' : (m?.food ?? '—') }}</td>
                  <td class="px-4 py-3.5 text-sm">
                    @if (p.order?.mode === 'Npo' || !m) { <span class="text-slate-400">—</span> }
                    @else if (!m.delivered) { <span class="text-xs text-slate-400">Not delivered yet</span> }
                    @else if (m.response) { <span class="chip" [class]="resp(m.response)">{{ m.response }}</span> }
                    @else { <span class="text-xs text-slate-400">Awaiting nurse report</span> }
                  </td>
                  <td class="px-4 py-3.5 text-sm text-slate-600 max-w-xs">{{ m?.response && m?.response !== 'Fully consumed' && m?.reason ? m?.reason : '-' }}</td>
                }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="cols().length" class="px-4 py-8 text-center text-sm text-slate-400">
                {{ isMeal() ? 'No patients in your wards have a ' + tab() + ' meal planned.' : 'No patients match your search criteria.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>`
})
export class PatientLookupComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);

  tabs = [{ key: 'all', label: 'All Patients' }, ...MEAL_TABS.map(m => ({ key: m, label: m }))];
  resp = responseClass;
  ward = signal('all');
  tab = signal('all');
  search = signal('');
  patients = signal<Patient[]>([]);

  isMeal = computed(() => this.tab() !== 'all');
  cols = computed(() => ['UHID/Name', 'IP No', 'Ward', 'Department', 'Bed No.', 'Condition']
    .concat(this.isMeal() ? ['Meal Provided', 'Consumption status', 'Reason'] : ['Status']));

  rows = computed(() => {
    const q = this.search().trim().toUpperCase();
    const tab = this.tab();
    return this.patients()
      .filter(p => {
        // meal tabs list only patients whose chart is frozen and who have that meal-time prescribed (NPO shows in every tab)
        if (tab !== 'all' && !(p.order?.frozen && p.order.currentDay != null && (p.order.mode === 'Npo' || p.order.slots.includes(tab)))) return false;
        const okWard = this.ward() === 'all' || p.ward === this.ward();
        const okSearch = !q || p.uhid.toUpperCase().includes(q) || p.ipNo.toUpperCase().includes(q) || p.name.toUpperCase().includes(q);
        return okWard && okSearch;
      })
      .sort((a, b) => Number(a.prescribed) - Number(b.prescribed));
  });

  constructor() { effect(() => { this.poll.tick(); untracked(() => this.api.patients().subscribe(p => this.patients.set(p))); }); }

  mealOf(p: Patient): MealStatus | undefined {
    const o = p.order;
    return o?.currentDay != null ? o.meals.find(m => m.day === o.currentDay && m.slot === this.tab()) : undefined;
  }

  open(p: Patient) { void this.router.navigate(['/doctor/patients', p.id], { queryParams: this.isMeal() ? { tab: 'status' } : {} }); }
}
