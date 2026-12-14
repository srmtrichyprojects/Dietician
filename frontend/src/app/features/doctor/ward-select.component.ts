import { Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { Ward } from '../../core/models';

/** Ward dropdown grouped by department; only the wards assigned to the signed-in user. */
@Component({
  selector: 'app-ward-select',
  imports: [FormsModule],
  template: `
  <select class="w-56 text-base border border-slate-200 rounded-xl px-4 py-3 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          [ngModel]="value()" (ngModelChange)="value.set($event)" aria-label="Filter by ward">
    <option value="all">All wards</option>
    @for (g of groups(); track g.dept) {
      <optgroup [label]="g.dept">
        @for (w of g.wards; track w.id) { <option [value]="w.name">{{ w.name }}</option> }
      </optgroup>
    }
  </select>`
})
export class WardSelectComponent {
  private auth = inject(AuthService);
  value = model('all');
  wards = input<Ward[] | null>(null);

  groups = computed(() => {
    const wards = this.wards() ?? this.auth.user()?.wards ?? [];
    const map = new Map<string, typeof wards>();
    for (const w of wards) map.set(w.department, [...(map.get(w.department) ?? []), w]);
    return [...map].map(([dept, ws]) => ({ dept, wards: ws }));
  });
}
