import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Patient } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { StatusTrackComponent } from '../dietitian/status-track.component';
import { WardSelectComponent, matchesDeptWard } from './ward-select.component';

@Component({
  selector: 'app-patient-lookup',
  imports: [FormsModule, WardSelectComponent, StatusTrackComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Patient Lookup</h1>
        <p class="text-sm text-slate-500 mt-0.5">Find and manage inpatient diet prescriptions</p>
      </div>
      <div class="flex items-end gap-3 flex-wrap max-w-full">
        <app-ward-select [(department)]="department" [(ward)]="ward" />
        <input class="input w-80 max-w-full shadow-sm" type="text" placeholder="Search by UHID, IP No or name…" [ngModel]="search()" (ngModelChange)="search.set($event)" name="q" />
      </div>
    </div>

    <div class="flex items-center gap-1 border-b border-slate-200">
      @for (t of listTabs; track t.key) {
        <button type="button" (click)="setList(t.key)" class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
          [class]="listView() === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">{{ t.label }}</button>
      }
    </div>

    @if (listView() === 'status') {
      <app-status-track [patients]="filteredPatients()" (open)="openStatus($event)" />
    } @else {
      <div class="card p-6">
        <h2 class="text-lg font-bold text-slate-900">Patient List</h2>
        <p class="text-sm text-slate-500 mt-1 mb-4">Click any row to open the complete patient profile and diet prescription form.</p>

        <div class="border border-slate-200 rounded-xl overflow-x-auto overflow-y-hidden">
          <table class="w-full min-w-max">
            <thead><tr class="bg-slate-50 border-b border-slate-200">
              @for (c of cols; track c) { <th class="th">{{ c }}</th> }
            </tr></thead>
            <tbody class="divide-y divide-slate-100">
              @for (p of rows(); track p.id) {
                <tr (click)="open(p)" class="cursor-pointer hover:bg-slate-50 transition-colors">
                  <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ p.name }}</p><p class="text-xs font-mono text-slate-500">{{ p.uhid }}</p></td>
                  <td class="px-4 py-3.5 text-xs font-mono text-slate-600">{{ p.ipNo }}</td>
                  <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.department }}</td>
                  <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ p.ward }}</td>
                  <td class="px-4 py-3.5 text-sm text-slate-600">{{ p.bed }}</td>
                  <td class="px-4 py-3.5 text-sm text-slate-700 max-w-xs truncate">{{ p.condition }}</td>
                  <td class="px-4 py-3.5">
                    <span class="chip" [class]="p.prescribed ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-amber-100 text-amber-700 border-amber-200'">
                      {{ p.prescribed ? 'Diet prescribed' : 'Prescription pending' }}</span>
                  </td>
                </tr>
              } @empty {
                <tr><td [attr.colspan]="cols.length" class="px-4 py-8 text-center text-sm text-slate-400">No patients match your search criteria.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  </div>`
})
export class PatientLookupComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);

  list = input<string>();
  listTabs = [{ key: 'patients' as const, label: 'Patient List' }, { key: 'status' as const, label: 'Status Track' }];
  listView = computed<'patients' | 'status'>(() => this.list() === 'status' ? 'status' : 'patients');

  cols = ['UHID/Name', 'IP No', 'Department', 'Ward', 'Bed No.', 'Condition', 'Status'];
  department = signal('all');
  ward = signal('all');
  search = signal('');
  patients = signal<Patient[]>([]);

  filteredPatients = computed(() => {
    const q = this.search().trim().toUpperCase();
    return this.patients().filter(p => {
      const okWard = matchesDeptWard(p, this.department(), this.ward());
      const okSearch = !q || p.uhid.toUpperCase().includes(q) || p.ipNo.toUpperCase().includes(q) || p.name.toUpperCase().includes(q);
      return okWard && okSearch;
    });
  });

  rows = computed(() => [...this.filteredPatients()].sort((a, b) => Number(a.prescribed) - Number(b.prescribed)));

  constructor() { effect(() => { this.poll.tick(); untracked(() => this.api.patients().subscribe(p => this.patients.set(p))); }); }

  setList(k: 'patients' | 'status') { void this.router.navigate(['/doctor/patients'], { queryParams: k === 'status' ? { list: 'status' } : {} }); }
  open(p: Patient) { void this.router.navigate(['/doctor/patients', p.id]); }
  openStatus(p: Patient) { void this.router.navigate(['/doctor/patients', p.id], { queryParams: { tab: 'status' } }); }
}
