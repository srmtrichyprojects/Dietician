import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AdminWard, Department } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-resources',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Resources</h1>
        <p class="text-sm text-slate-500 mt-0.5">Manage hospital departments and wards</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <button type="button" class="btn-primary" (click)="openAddDept()">Add department</button>
        <button type="button" class="btn-primary" (click)="openAddWard()">Add ward</button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h2 class="font-semibold text-slate-800">Wards</h2>
      </div>
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Ward</th><th class="th">Department</th><th class="th">Total beds</th><th class="th">Actions</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (w of wards(); track w.id) {
              <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ w.name }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ w.department }}</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ w.totalBeds }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <button type="button" class="btn-outline py-1.5 px-3 text-xs" (click)="openEditWard(w)">Edit</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="px-5 py-10 text-center text-sm text-slate-400">{{ loaded() ? 'No wards configured' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>

  @if (deptModalOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-md flex flex-col gap-4 fade-in">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-slate-900">Add Department</h3>
          <button type="button" (click)="closeDeptModal()" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>

        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-500">Department Name *</span>
          <input type="text" class="input" [ngModel]="deptName()" (ngModelChange)="deptName.set($event)" placeholder="e.g. Neurology" />
        </label>

        @if (deptError()) {
          <p class="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{{ deptError() }}</p>
        }

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" class="btn-outline" (click)="closeDeptModal()" [disabled]="deptSaving()">Cancel</button>
          <button type="button" class="btn-primary" (click)="saveDept()" [disabled]="deptSaving()">{{ deptSaving() ? 'Saving…' : 'Save department' }}</button>
        </div>
      </div>
    </div>
  }

  @if (wardModalOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-md flex flex-col gap-4 fade-in">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-slate-900">{{ editingWardId() ? 'Edit Ward' : 'Add Ward' }}</h3>
          <button type="button" (click)="closeWardModal()" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>

        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-500">Ward Name *</span>
          <input type="text" class="input" [ngModel]="wardName()" (ngModelChange)="wardName.set($event)" placeholder="e.g. Ward 8" />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-500">Department *</span>
          <select class="input" [ngModel]="wardDeptId()" (ngModelChange)="wardDeptId.set($event)">
            <option [ngValue]="null">Select department</option>
            @for (d of departments(); track d.id) { <option [ngValue]="d.id">{{ d.name }}</option> }
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-slate-500">Total Beds *</span>
          <input type="number" min="1" step="1" class="input" [ngModel]="wardTotalBeds()"
            (ngModelChange)="wardTotalBeds.set($event)" (blur)="wardTotalBedsTouched.set(true)" placeholder="e.g. 10" />
          @if ((wardTotalBedsTouched() || wardSubmitted()) && wardBedsInvalid()) {
            <span class="text-[11px] text-red-600">Total beds must be a whole number of at least 1.</span>
          }
        </label>

        @if (wardError()) {
          <p class="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{{ wardError() }}</p>
        }

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" class="btn-outline" (click)="closeWardModal()" [disabled]="wardSaving()">Cancel</button>
          <button type="button" class="btn-primary" (click)="saveWard()" [disabled]="wardSaving()">{{ wardSaving() ? 'Saving…' : 'Save ward' }}</button>
        </div>
      </div>
    </div>
  }
  `
})
export class AdminResourcesComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  wards = signal<AdminWard[]>([]);
  departments = signal<Department[]>([]);
  loaded = signal(false);

  deptModalOpen = signal(false);
  deptName = signal('');
  deptError = signal('');
  deptSaving = signal(false);

  wardModalOpen = signal(false);
  editingWardId = signal<number | null>(null);
  wardName = signal('');
  wardDeptId = signal<number | null>(null);
  wardTotalBeds = signal<number | null>(null);
  wardTotalBedsTouched = signal(false);
  wardSubmitted = signal(false);
  wardError = signal('');
  wardSaving = signal(false);

  constructor() {
    this.loadDepartments();
    effect(() => {
      this.poll.tick();
      untracked(() => this.loadWards());
    });
  }

  private loadDepartments() {
    this.api.adminDepartments().subscribe(d => this.departments.set(d));
  }

  private loadWards() {
    this.api.adminWards().subscribe({
      next: list => { this.wards.set(list); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }

  openAddDept() {
    this.deptName.set('');
    this.deptError.set('');
    this.deptModalOpen.set(true);
  }

  closeDeptModal() { if (!this.deptSaving()) this.deptModalOpen.set(false); }

  saveDept() {
    const name = this.deptName().trim();
    if (!name) { this.deptError.set('Department name is required.'); return; }
    if (this.departments().some(d => d.name.toLowerCase() === name.toLowerCase())) {
      this.deptError.set(`Department '${name}' already exists.`);
      return;
    }

    this.deptError.set('');
    this.deptSaving.set(true);
    this.api.createAdminDepartment(name).subscribe({
      next: () => {
        this.deptSaving.set(false);
        this.deptModalOpen.set(false);
        this.loadDepartments();
      },
      error: e => {
        this.deptSaving.set(false);
        this.deptError.set(errMsg(e, 'Could not save department.'));
      }
    });
  }

  openAddWard() {
    this.loadDepartments();
    this.editingWardId.set(null);
    this.wardName.set('');
    this.wardDeptId.set(this.departments()[0]?.id ?? null);
    this.wardTotalBeds.set(null);
    this.wardTotalBedsTouched.set(false);
    this.wardSubmitted.set(false);
    this.wardError.set('');
    this.wardModalOpen.set(true);
  }

  openEditWard(w: AdminWard) {
    this.loadDepartments();
    this.editingWardId.set(w.id);
    this.wardName.set(w.name);
    this.wardDeptId.set(w.departmentId);
    this.wardTotalBeds.set(w.totalBeds);
    this.wardTotalBedsTouched.set(false);
    this.wardSubmitted.set(false);
    this.wardError.set('');
    this.wardModalOpen.set(true);
  }

  wardBedsInvalid(): boolean {
    const raw = this.wardTotalBeds();
    if (raw === null || raw === undefined) return true;
    const n = Number(raw);
    return !Number.isInteger(n) || n < 1;
  }

  closeWardModal() { if (!this.wardSaving()) this.wardModalOpen.set(false); }

  saveWard() {
    this.wardSubmitted.set(true);
    const name = this.wardName().trim();
    const deptId = this.wardDeptId();
    const rawBeds = this.wardTotalBeds();
    const beds = Number(rawBeds);

    if (!name) { this.wardError.set('Ward name is required.'); return; }
    if (!deptId) { this.wardError.set('Select a department.'); return; }
    if (rawBeds === null || rawBeds === undefined || !Number.isInteger(beds) || beds < 1) {
      this.wardError.set('Total beds must be a whole number of at least 1.');
      return;
    }

    this.wardError.set('');
    this.wardSaving.set(true);
    const req$ = this.editingWardId()
      ? this.api.updateAdminWard(this.editingWardId()!, { name, departmentId: deptId, totalBeds: beds })
      : this.api.createAdminWard({ name, departmentId: deptId, totalBeds: beds });

    req$.subscribe({
      next: () => {
        this.wardSaving.set(false);
        this.wardModalOpen.set(false);
        this.loadWards();
      },
      error: e => {
        this.wardSaving.set(false);
        this.wardError.set(errMsg(e, 'Could not save ward.'));
      }
    });
  }
}
