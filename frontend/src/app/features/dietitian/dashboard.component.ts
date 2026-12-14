import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Patient, Ward } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { todayLong } from '../../core/util';
import { StatusGuideBarComponent, GuideItem } from '../../shared/status-guide-bar.component';
import { WardSelectComponent } from '../doctor/ward-select.component';
import { DietTableComponent } from './diet-table.component';
import { MODE_FILTERS, STATUS_FILTERS, applyFilters } from './dietitian-filters';

@Component({
  selector: 'app-dietitian-dashboard',
  imports: [FormsModule, DietTableComponent, StatusGuideBarComponent, WardSelectComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p class="text-sm text-slate-500 mt-0.5">{{ today }}</p>
      </div>
      <div class="flex items-end gap-3 flex-wrap">
        <div class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Ward</span>
          <app-ward-select [(value)]="ward" [wards]="wards()" /></div>
        <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Diet Type</span>
          <select class="input" name="mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
            @for (m of modes; track m) { <option [value]="m">{{ m }}</option> }
          </select></label>
        <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Status</span>
          <select class="input" name="status" [ngModel]="status()" (ngModelChange)="status.set($event)">
            @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
          </select></label>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-4">
      <div class="rounded-2xl p-5 border border-slate-200 bg-white">
        <p class="text-sm text-slate-500 mb-2">Total cases received</p>
        <p class="text-4xl font-bold text-slate-900">{{ filtered().length }}</p>
        <p class="text-xs text-slate-400 mt-1.5">Active in selected filters</p>
      </div>
      <div class="rounded-2xl p-5 border border-emerald-100 bg-emerald-50">
        <p class="text-sm text-emerald-700 mb-2">Completed cases</p>
        <p class="text-4xl font-bold text-slate-900">{{ completed() }}</p>
        <p class="text-xs text-emerald-700 mt-1.5">Diet plans finalized</p>
      </div>
      <div class="rounded-2xl p-5 bg-emerald-600 text-white">
        <p class="text-sm text-emerald-100 mb-2">Pending cases</p>
        <p class="text-4xl font-bold">{{ filtered().length - completed() }}</p>
        <p class="text-xs text-emerald-100 mt-1.5">Diet plans awaiting</p>
      </div>
    </div>

    <app-status-guide-bar [items]="guide" />

    <div class="card overflow-hidden">
      <div class="flex items-center justify-between px-5 py-4 border-b border-slate-100">
        <h2 class="font-semibold text-slate-800">Patient list</h2>
        <span class="text-xs text-slate-400">{{ filtered().length }} patient{{ filtered().length === 1 ? '' : 's' }}</span>
      </div>
      <app-diet-table [patients]="filtered()" [empty]="loaded() ? 'No patients match the selected filters.' : 'Loading…'" (pick)="open($event)" />
    </div>
  </div>`
})
export class DietitianDashboardComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);

  guide: GuideItem[] = [
    { label: 'Pending', text: 'Chart not ready', color: 'text-amber-700' },
    { label: 'Sent to nurse', text: 'Chart sent to nurse', color: 'text-indigo-700' },
    { label: 'Yet to freeze', text: 'Nurse confirmed', color: 'text-blue-700' },
    { label: 'Queried', text: 'Nurse raised query', color: 'text-red-700' },
    { label: 'Freezed', text: 'Sent to kitchen', color: 'text-emerald-700' }
  ];
  today = todayLong();
  modes = MODE_FILTERS; statuses = STATUS_FILTERS;
  ward = signal('all'); mode = signal('All'); status = signal('All');
  patients = signal<Patient[]>([]);
  wards = signal<Ward[]>([]);
  loaded = signal(false);

  filtered = computed(() => applyFilters(this.patients(), this.ward(), this.mode(), this.status()));
  completed = computed(() => this.filtered().filter(p => p.order?.frozen).length);

  constructor() {
    this.api.lookups().subscribe(l => this.wards.set(l.wards));
    effect(() => { this.poll.tick(); untracked(() => this.api.patients().subscribe({ next: p => { this.patients.set(p); this.loaded.set(true); }, error: () => this.loaded.set(true) })); });
  }

  open(p: Patient) { void this.router.navigate(['/dietitian/planning'], { queryParams: { patient: p.id } }); }
}
