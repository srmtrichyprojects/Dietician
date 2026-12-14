import { Component, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { PatientTodayDiet } from '../../core/models';
import { isoToDisp } from '../../core/util';

@Component({
  selector: 'app-patient-my-diet',
  template: `
  <div class="flex flex-col gap-5 max-w-4xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div>
        <h1 class="text-xl sm:text-2xl font-bold text-slate-900">My Diet</h1>
        @if (data(); as d) {
          <p class="text-sm text-slate-500 mt-0.5">{{ fmtDate(d.today) }}</p>
        }
      </div>
      @if (data(); as d) {
        @if (d.hasPlanForToday && d.currentDay && d.totalDays) {
          <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200 w-fit">Day {{ d.currentDay }} of {{ d.totalDays }}</span>
        }
      }
    </div>

    @if (!loaded()) {
      <div class="card p-10 text-center text-sm text-slate-400">Loading…</div>
    } @else if (!data()?.hasPlanForToday) {
      <div class="card p-10 text-center text-sm text-slate-400">No diet plan for today</div>
    } @else {
      @let d = data()!;
      <div class="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/40 border-emerald-200">
        <div>
          <p class="text-xs font-medium text-slate-500">Prescribed diet</p>
          <p class="text-sm sm:text-base font-bold text-slate-900 mt-0.5">{{ d.dietType || 'Diet Plan' }}</p>
        </div>
        <div class="text-left sm:text-right">
          <p class="text-xs font-medium text-slate-500">Total calories today</p>
          <p class="text-lg sm:text-xl font-bold text-emerald-700">{{ d.totalCalories }} kcal</p>
        </div>
      </div>

      <div class="hidden md:block card overflow-hidden">
        <div class="overflow-x-auto overflow-y-hidden">
          <table class="w-full">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200">
                <th class="th">Meal</th>
                <th class="th">Food</th>
                <th class="th">Servings</th>
                <th class="th">Calories (kcal)</th>
                <th class="th">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (slot of d.slots; track slot.slot) {
                @for (item of slot.items; track $index; let idx = $index) {
                  <tr class="hover:bg-slate-50 transition-colors align-top">
                    @if (idx === 0) {
                      <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap" [attr.rowspan]="slot.items.length">{{ slot.slot }}</td>
                    }
                    <td class="px-4 py-3.5 text-sm font-medium text-slate-800">{{ item.foodName }}</td>
                    <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ item.servings }} {{ item.unit }}</td>
                    <td class="px-4 py-3.5 text-sm font-semibold text-slate-700 whitespace-nowrap">{{ item.calories }} kcal</td>
                    @if (idx === 0) {
                      <td class="px-4 py-3.5 whitespace-nowrap" [attr.rowspan]="slot.items.length">
                        <span class="chip" [class]="stateChip(slot.state)">{{ slot.state }}</span>
                      </td>
                    }
                  </tr>
                }
              }
            </tbody>
            <tfoot>
              <tr class="bg-slate-50 border-t border-slate-200">
                <td colspan="3" class="px-4 py-3.5 text-sm font-bold text-slate-900">Total calories</td>
                <td class="px-4 py-3.5 text-sm font-bold text-emerald-700 whitespace-nowrap">{{ d.totalCalories }} kcal</td>
                <td class="px-4 py-3.5"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div class="md:hidden flex flex-col gap-4">
        @for (slot of d.slots; track slot.slot) {
          <section class="card overflow-hidden">
            <div class="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2.5">
                <h2 class="text-sm sm:text-base font-bold text-slate-900">{{ slot.slot }}</h2>
                <span class="chip" [class]="stateChip(slot.state)">{{ slot.state }}</span>
              </div>
              <span class="text-xs sm:text-sm font-semibold text-slate-600">{{ slot.slotCalories }} kcal</span>
            </div>

            <div class="divide-y divide-slate-100">
              @for (item of slot.items; track $index) {
                <div class="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-slate-800">{{ item.foodName }}</p>
                    <p class="text-xs text-slate-500 mt-0.5">{{ item.servings }} {{ item.unit }}</p>
                  </div>
                  <span class="text-sm font-semibold text-slate-700 whitespace-nowrap">{{ item.calories }} kcal</span>
                </div>
              }
            </div>
          </section>
        }
      </div>
    }
  </div>`
})
export class PatientMyDietComponent {
  private api = inject(ApiService);
  fmtDate = isoToDisp;
  data = signal<PatientTodayDiet | null>(null);
  loaded = signal(false);

  constructor() {
    this.api.patientToday().subscribe({
      next: res => { this.data.set(res); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }

  stateChip(state: string): string {
    switch (state) {
      case 'Consumed': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Delivered': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Dispatched': return 'bg-sky-50 text-sky-700 border-sky-200';
      default: return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  }
}
