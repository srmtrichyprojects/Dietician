import { Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { Patient, Ward } from '../../core/models';

/** Shared Department + Ward filter helper (matches "all" or exact name). */
export function matchesDeptWard(p: Pick<Patient, 'department' | 'ward'>, department: string, ward: string): boolean {
  return (department === 'all' || p.department === department) && (ward === 'all' || p.ward === ward);
}

/** Independent Department + Ward dropdowns; uses provided wards or the signed-in user's assigned wards. */
@Component({
  selector: 'app-ward-select',
  imports: [FormsModule],
  template: `
  <div class="flex items-end gap-3 flex-wrap max-w-full">
    <label class="flex flex-col gap-1 max-w-full">
      <span class="text-xs font-semibold text-slate-400">Department</span>
      <select class="w-56 max-w-full text-base border border-slate-200 rounded-xl px-4 py-3 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
              [ngModel]="department()" (ngModelChange)="onDepartmentChange($event)" aria-label="Filter by department">
        <option value="all">All departments</option>
        @for (d of departments(); track d) { <option [value]="d">{{ d }}</option> }
      </select>
    </label>
    <label class="flex flex-col gap-1 max-w-full">
      <span class="text-xs font-semibold text-slate-400">Ward</span>
      <select class="w-56 max-w-full text-base border border-slate-200 rounded-xl px-4 py-3 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
              [ngModel]="ward()" (ngModelChange)="ward.set($event)" aria-label="Filter by ward">
        <option value="all">All wards</option>
        @for (w of filteredWards(); track w.id) { <option [value]="w.name">{{ w.name }}</option> }
      </select>
    </label>
  </div>`
})
export class WardSelectComponent {
  private auth = inject(AuthService);
  department = model('all');
  ward = model('all');
  wards = input<Ward[] | null>(null);

  private allWards = computed(() => this.wards() ?? this.auth.user()?.wards ?? []);

  departments = computed(() => [...new Set(this.allWards().map(w => w.department))]);

  filteredWards = computed(() => {
    const dept = this.department();
    const list = this.allWards();
    return dept === 'all' ? list : list.filter(w => w.department === dept);
  });

  onDepartmentChange(nextDept: string) {
    this.department.set(nextDept);
    const curWard = this.ward();
    if (nextDept !== 'all' && curWard !== 'all' && !this.allWards().some(w => w.department === nextDept && w.name === curWard)) {
      this.ward.set('all');
    }
  }
}
