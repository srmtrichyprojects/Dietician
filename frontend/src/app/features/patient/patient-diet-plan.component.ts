import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { PatientDietPlan, PatientPlanDay } from '../../core/models';
import { dateTimeOf, isoToDisp, responseClass } from '../../core/util';

@Component({
  selector: 'app-patient-diet-plan',
  template: `
  <div class="flex flex-col gap-5 max-w-4xl mx-auto">
    <div>
      <h1 class="text-xl sm:text-2xl font-bold text-slate-900">Diet Plan</h1>
      <p class="text-sm text-slate-500 mt-0.5">Day-by-day meals prescribed for your stay</p>
    </div>

    @if (!loaded()) {
      <div class="card p-10 text-center text-sm text-slate-400">Loading…</div>
    } @else if (!plan()?.hasPlan || !plan()!.dayPlans.length) {
      <div class="card p-10 text-center text-sm text-slate-400">Nothing to show yet</div>
    } @else {
      @let p = plan()!;
      <div class="card p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <p class="text-xs text-slate-400">Patient type</p>
          <p class="text-sm font-semibold text-slate-900 mt-0.5">{{ p.patientType || '—' }}</p>
        </div>
        <div>
          <p class="text-xs text-slate-400">Duration</p>
          <p class="text-sm font-semibold text-slate-900 mt-0.5">{{ p.days }} {{ p.days === 1 ? 'day' : 'days' }}</p>
        </div>
        <div>
          <p class="text-xs text-slate-400">Schedule dates</p>
          <p class="text-sm font-semibold text-slate-900 mt-0.5">
            {{ p.startDate ? fmtDate(p.startDate) : '—' }} – {{ p.endDate ? fmtDate(p.endDate) : '—' }}
          </p>
        </div>
      </div>

      <div class="card overflow-hidden">
        <div class="px-4 sm:px-5 pt-3 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          @for (d of p.dayPlans; track d.dayNumber) {
            <button type="button" (click)="selectedDay.set(d.dayNumber)"
              class="flex flex-col items-start px-3.5 py-2 text-left border-b-2 -mb-px whitespace-nowrap transition-colors"
              [class]="activeDayNumber() === d.dayNumber ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-700'">
              <span class="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                Day {{ d.dayNumber }}
                @if (p.currentDay === d.dayNumber) {
                  <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Today</span>
                }
              </span>
              <span class="text-[11px] text-slate-400">{{ fmtDate(d.date) }}</span>
            </button>
          }
        </div>

        @if (activeDay(); as day) {
          <div class="p-4 sm:p-5 flex flex-col gap-4">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <p class="text-sm font-semibold text-slate-700">Day {{ day.dayNumber }} · {{ fmtDate(day.date) }}</p>
              <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">{{ day.totalCalories }} kcal total</span>
            </div>

            @if (!day.slots.length) {
              <p class="py-8 text-center text-sm text-slate-400">Nothing to show yet</p>
            } @else {
              <div class="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
                <div class="overflow-x-auto overflow-y-hidden">
                  <table class="w-full">
                    <thead>
                      <tr class="bg-slate-50 border-b border-slate-200">
                        <th class="th">Meal</th>
                        <th class="th">Food</th>
                        <th class="th">Servings</th>
                        <th class="th">Calories (kcal)</th>
                        <th class="th">Consumption</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      @for (slot of day.slots; track slot.slot) {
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
                                @if (hasConsumption(slot.consumptionStatus)) {
                                  <div class="flex flex-col items-start gap-1">
                                    <span class="chip text-[11px]" [class]="respClass(slot.consumptionStatus)">{{ slot.consumptionStatus }}</span>
                                    @if (slot.reportedAtUtc) {
                                      <span class="text-xs text-slate-400">Recorded {{ fmtDateTime(slot.reportedAtUtc) }}</span>
                                    }
                                  </div>
                                } @else {
                                  <span class="text-xs text-slate-400">{{ slot.consumptionStatus }}</span>
                                }
                              </td>
                            }
                          </tr>
                        }
                      }
                    </tbody>
                    <tfoot>
                      <tr class="bg-slate-50 border-t border-slate-200">
                        <td colspan="3" class="px-4 py-3.5 text-sm font-bold text-slate-900">Total calories</td>
                        <td class="px-4 py-3.5 text-sm font-bold text-emerald-700 whitespace-nowrap">{{ day.totalCalories }} kcal</td>
                        <td class="px-4 py-3.5"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div class="md:hidden flex flex-col gap-3">
                @for (slot of day.slots; track slot.slot) {
                  <div class="border border-slate-200 rounded-xl overflow-hidden">
                    <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                      <span class="text-sm font-semibold text-slate-800">{{ slot.slot }}</span>
                      <span class="text-xs font-semibold text-slate-600">{{ slot.slotCalories }} kcal</span>
                    </div>
                    <div class="divide-y divide-slate-100">
                      @for (item of slot.items; track $index) {
                        <div class="px-4 py-2.5 flex items-center justify-between gap-3">
                          <div class="min-w-0">
                            <p class="text-sm font-medium text-slate-800">{{ item.foodName }}</p>
                            <p class="text-xs text-slate-500">{{ item.servings }} {{ item.unit }}</p>
                          </div>
                          <span class="text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap">{{ item.calories }} kcal</span>
                        </div>
                      }
                    </div>
                    <div class="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      <span class="text-xs font-medium text-slate-500">Consumption</span>
                      @if (hasConsumption(slot.consumptionStatus)) {
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="chip text-[11px]" [class]="respClass(slot.consumptionStatus)">{{ slot.consumptionStatus }}</span>
                          @if (slot.reportedAtUtc) {
                            <span class="text-xs text-slate-400">Recorded {{ fmtDateTime(slot.reportedAtUtc) }}</span>
                          }
                        </div>
                      } @else {
                        <span class="text-xs text-slate-400">{{ slot.consumptionStatus }}</span>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>
    }
  </div>`
})
export class PatientDietPlanComponent {
  private api = inject(ApiService);
  fmtDate = isoToDisp;
  fmtDateTime = dateTimeOf;
  respClass = responseClass;
  plan = signal<PatientDietPlan | null>(null);
  loaded = signal(false);
  selectedDay = signal<number | null>(null);

  hasConsumption = (status: string) =>
    status === 'Fully consumed' || status === 'Partially consumed' || status === 'Not consumed';

  activeDayNumber = computed(() => {
    const sel = this.selectedDay();
    if (sel !== null) return sel;
    const p = this.plan();
    if (!p?.dayPlans.length) return 1;
    return p.currentDay ?? p.dayPlans[0].dayNumber;
  });

  activeDay = computed<PatientPlanDay | null>(() => {
    const n = this.activeDayNumber();
    return this.plan()?.dayPlans.find(d => d.dayNumber === n) ?? null;
  });

  constructor() {
    this.api.patientPlan().subscribe({
      next: res => { this.plan.set(res); this.loaded.set(true); },
      error: () => this.loaded.set(true)
    });
  }
}
