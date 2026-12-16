import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AdminUser, AdminWard, Department, Role, SaveAdminUserRequest } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { IconComponent } from '../../shared/icon.component';

const STAFF_ROLES: Role[] = ['Doctor', 'Dietitian', 'Nurse', 'Kitchen', 'Transport'];

@Component({
  selector: 'app-admin-users',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Users</h1>
        <p class="text-sm text-slate-500 mt-0.5">Manage staff accounts, roles and ward assignments</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <div class="relative w-64">
          <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
            <app-icon name="search" size="w-4 h-4" />
          </span>
          <input type="text" class="input pl-10 w-full" placeholder="Search name or staff ID"
            [ngModel]="search()" (ngModelChange)="onSearch($event)" />
        </div>
        <button type="button" class="btn-primary" (click)="openAdd()">Add user</button>
      </div>
    </div>

    <div class="flex items-center gap-1 border-b border-slate-200 -mb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      @for (r of roles; track r) {
        <button type="button" (click)="tab.set(r)"
          class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap"
          [class]="tab() === r ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
          {{ r }}
          <span class="text-xs font-semibold px-1.5 py-0.5 rounded-full"
            [class]="tab() === r ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'">{{ countOf(r) }}</span>
        </button>
      }
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Staff ID</th><th class="th">Name</th><th class="th">Department</th>
            <th class="th">Designation</th><th class="th">Ward(s)</th><th class="th">Contact</th><th class="th">Actions</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (u of rows(); track u.id) {
              <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-4 py-3.5 text-xs font-mono font-semibold text-emerald-700 whitespace-nowrap">{{ u.staffId }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <p class="text-sm font-semibold text-slate-800">{{ u.fullName }}</p>
                  <p class="text-xs text-slate-400">{{ u.email }}</p>
                </td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ u.department || '—' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ u.designation || '—' }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600">
                  @if (u.wards.length > 0) {
                    <div class="flex flex-wrap gap-1">
                      @for (w of u.wards; track w.id) {
                        <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">{{ w.name }}</span>
                      }
                    </div>
                  } @else {
                    <span class="text-slate-400">—</span>
                  }
                </td>
                <td class="px-4 py-3.5 text-sm font-mono text-slate-600 whitespace-nowrap">{{ u.phone || '—' }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <button type="button" class="btn-outline py-1.5 px-3 text-xs" (click)="openEdit(u)">Edit</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No ' + tab().toLowerCase() + ' users found' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  </div>

  @if (modalOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-xl flex flex-col gap-4 fade-in">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-slate-900">{{ editingId() ? 'Edit User' : 'Add User' }}</h3>
          <button type="button" (click)="closeModal()" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Staff ID *</span>
            <input type="text" class="input" [disabled]="editingId() !== null"
              [class.bg-slate-100]="editingId() !== null"
              [ngModel]="formStaffId()" (ngModelChange)="formStaffId.set($event)" placeholder="e.g. DOC-004" />
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Role *</span>
            <select class="input" [ngModel]="formRole()" (ngModelChange)="onRoleChange($event)">
              @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
            </select>
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Full Name *</span>
            <input type="text" class="input" [ngModel]="formName()" (ngModelChange)="formName.set($event)" placeholder="Full name" />
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Email *</span>
            <input type="email" class="input" [ngModel]="formEmail()" (ngModelChange)="formEmail.set($event)" placeholder="user@nutricare.com" />
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Department *</span>
            <input type="text" list="admin-dept-options" class="input"
              [ngModel]="formDepartment()" (ngModelChange)="formDepartment.set($event)" placeholder="Department" />
            <datalist id="admin-dept-options">
              @for (d of deptSuggestions(); track d) { <option [value]="d"></option> }
            </datalist>
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Designation *</span>
            <input type="text" class="input" [ngModel]="formDesignation()" (ngModelChange)="formDesignation.set($event)" placeholder="e.g. Senior Consultant" />
          </label>

          <label class="flex flex-col gap-1 sm:col-span-2">
            <span class="text-xs font-semibold text-slate-500">Contact Phone</span>
            <input type="text" class="input" [ngModel]="formPhone()" (ngModelChange)="formPhone.set($event)" placeholder="e.g. 9876543210" />
          </label>
        </div>

        @if (formRole() === 'Nurse') {
          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Assigned Ward (select 1) *</span>
            <select class="input" [ngModel]="nurseWardId()" (ngModelChange)="setNurseWard($event)">
              <option [ngValue]="null">Select a ward</option>
              @for (w of wards(); track w.id) { <option [ngValue]="w.id">{{ w.name }} ({{ w.department }})</option> }
            </select>
          </label>
        } @else if (formRole() === 'Doctor') {
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-slate-500">Assigned Wards (select at least 1) *</span>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              @for (w of wards(); track w.id) {
                <label class="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors"
                  [class]="isWardSelected(w.id) ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold' : 'border-slate-200 text-slate-700 hover:bg-slate-50'">
                  <input type="checkbox" class="accent-emerald-600" [checked]="isWardSelected(w.id)" (change)="toggleWard(w.id)" />
                  <span class="truncate">{{ w.name }}</span>
                </label>
              }
            </div>
          </div>
        }

        @if (editingId() === null) {
          <label class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500">Password (min 8 characters) *</span>
            <input type="password" class="input" [ngModel]="formPassword()" (ngModelChange)="formPassword.set($event)" placeholder="At least 8 characters" />
          </label>
        } @else {
          <div class="flex flex-col gap-2 pt-1 border-t border-slate-100">
            <label class="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer w-fit">
              <input type="checkbox" class="accent-emerald-600" [ngModel]="resetPwd()" (ngModelChange)="onToggleReset($event)" />
              <span>Reset password</span>
            </label>
            @if (resetPwd()) {
              <input type="password" class="input" [ngModel]="formPassword()" (ngModelChange)="formPassword.set($event)" placeholder="New password (min 8 characters)" />
            }
          </div>
        }

        @if (error()) {
          <p class="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{{ error() }}</p>
        }

        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" class="btn-outline" (click)="closeModal()" [disabled]="saving()">Cancel</button>
          <button type="button" class="btn-primary" (click)="save()" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save user' }}</button>
        </div>
      </div>
    </div>
  }
  `
})
export class AdminUsersComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  readonly roles = STAFF_ROLES;

  tab = signal<Role>('Doctor');
  search = signal('');
  allUsers = signal<AdminUser[]>([]);
  wards = signal<AdminWard[]>([]);
  departments = signal<Department[]>([]);
  loaded = signal(false);

  modalOpen = signal(false);
  editingId = signal<number | null>(null);
  formStaffId = signal('');
  formName = signal('');
  formEmail = signal('');
  formRole = signal<Role>('Doctor');
  formDepartment = signal('');
  formDesignation = signal('');
  formPhone = signal('');
  formWardIds = signal<number[]>([]);
  formPassword = signal('');
  resetPwd = signal(false);
  error = signal('');
  saving = signal(false);

  rows = computed(() => {
    const s = this.search().trim().toLowerCase();
    return this.allUsers().filter(u =>
      u.role === this.tab() &&
      (!s || u.fullName.toLowerCase().includes(s) || u.staffId.toLowerCase().includes(s) || u.email.toLowerCase().includes(s))
    );
  });

  deptSuggestions = computed(() => {
    const set = new Set<string>(this.departments().map(d => d.name));
    for (const u of this.allUsers()) if (u.department) set.add(u.department);
    set.add('Clinical Nutrition');
    set.add('Food Services');
    set.add('Patient Logistics');
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  nurseWardId = computed(() => this.formWardIds()[0] ?? null);

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.loadMeta();
    effect(() => {
      this.poll.tick();
      untracked(() => this.loadUsers());
    });
  }

  countOf(r: Role): number {
    return this.allUsers().filter(u => u.role === r).length;
  }

  onSearch(val: string) {
    this.search.set(val);
  }

  private loadMeta() {
    this.api.adminWards().subscribe(w => this.wards.set(w));
    this.api.adminDepartments().subscribe(d => this.departments.set(d));
  }

  private loadUsers() {
    this.api.adminUsers('', '').subscribe({
      next: list => { this.allUsers.set(list); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }

  openAdd() {
    this.loadMeta();
    this.editingId.set(null);
    this.formStaffId.set('');
    this.formName.set('');
    this.formEmail.set('');
    this.formRole.set(this.tab());
    this.formDepartment.set('');
    this.formDesignation.set('');
    this.formPhone.set('');
    this.formWardIds.set([]);
    this.formPassword.set('');
    this.resetPwd.set(false);
    this.error.set('');
    this.modalOpen.set(true);
  }

  openEdit(u: AdminUser) {
    this.loadMeta();
    this.editingId.set(u.id);
    this.formStaffId.set(u.staffId);
    this.formName.set(u.fullName);
    this.formEmail.set(u.email);
    this.formRole.set(u.role);
    this.formDepartment.set(u.department);
    this.formDesignation.set(u.designation);
    this.formPhone.set(u.phone);
    this.formWardIds.set(u.wards.map(w => w.id));
    this.formPassword.set('');
    this.resetPwd.set(false);
    this.error.set('');
    this.modalOpen.set(true);
  }

  closeModal() {
    if (this.saving()) return;
    this.modalOpen.set(false);
  }

  onRoleChange(r: Role) {
    this.formRole.set(r);
    if (r === 'Nurse') {
      const first = this.formWardIds()[0];
      this.formWardIds.set(first ? [first] : []);
    } else if (r !== 'Doctor') {
      this.formWardIds.set([]);
    }
  }

  setNurseWard(id: number | null) {
    this.formWardIds.set(id ? [id] : []);
  }

  isWardSelected(id: number): boolean {
    return this.formWardIds().includes(id);
  }

  toggleWard(id: number) {
    const cur = this.formWardIds();
    this.formWardIds.set(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  }

  onToggleReset(val: boolean) {
    this.resetPwd.set(val);
    if (!val) this.formPassword.set('');
  }

  save() {
    const isEdit = this.editingId() !== null;
    const role = this.formRole();
    const staffId = this.formStaffId().trim();
    const fullName = this.formName().trim();
    const email = this.formEmail().trim();
    const department = this.formDepartment().trim();
    const designation = this.formDesignation().trim();
    const phone = this.formPhone().trim();
    const password = this.formPassword();

    if (!isEdit && !staffId) { this.error.set('Staff ID is required.'); return; }
    if (!fullName) { this.error.set('Full name is required.'); return; }
    if (!email) { this.error.set('Email is required.'); return; }
    if (!department) { this.error.set('Department is required.'); return; }
    if (!designation) { this.error.set('Designation is required.'); return; }

    let wardIds: number[] = [];
    if (role === 'Doctor') {
      wardIds = this.formWardIds();
      if (wardIds.length === 0) { this.error.set('Select at least one ward for Doctor.'); return; }
    } else if (role === 'Nurse') {
      wardIds = this.formWardIds().slice(0, 1);
      if (wardIds.length !== 1) { this.error.set('Select exactly one ward for Nurse.'); return; }
    }

    if (!isEdit && password.length < 8) {
      this.error.set('Password must be at least 8 characters.'); return;
    }
    if (isEdit && this.resetPwd() && password.length < 8) {
      this.error.set('New password must be at least 8 characters.'); return;
    }

    const body: SaveAdminUserRequest = {
      staffId, fullName, email, role, department, designation, phone,
      password: (!isEdit || this.resetPwd()) ? password : null,
      wardIds
    };

    this.error.set('');
    this.saving.set(true);
    const req$ = isEdit
      ? this.api.updateAdminUser(this.editingId()!, body)
      : this.api.createAdminUser(body);

    req$.subscribe({
      next: saved => {
        this.saving.set(false);
        this.modalOpen.set(false);
        this.tab.set(saved.role);
        this.loadUsers();
      },
      error: e => {
        this.saving.set(false);
        this.error.set(errMsg(e, 'Could not save user.'));
      }
    });
  }
}
