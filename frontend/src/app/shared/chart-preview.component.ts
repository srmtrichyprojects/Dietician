import { Component, computed, input } from '@angular/core';
import { Assessment, Chart, Food } from '../core/models';

export interface PreviewRow { day?: number; meal: string; code: string; name: string; cost: string; qty: string; unit: string; cal: number; instruction: string; revised?: boolean; }
export interface PreviewData { npo: boolean; modeLabel: string; subType: string; costCategory: string; a: Assessment; rows: PreviewRow[]; /** show only the fields that have a value (entered / changed) */ changedOnly?: boolean; /** hide the Qty and Unit columns */ hideQty?: boolean; }

export const blankAssessment = (): Assessment => ({
  height: '', weight: '', bmiText: '—', ibwText: '—', diagnosis: '', history: [], historyRemarks: '', onMedication: '',
  giSymptoms: [], functional: '', functionalNotes: '', foodPref: '', allergy: '', drugAllergy: '', appetite: 'Normal', appetiteChange: '',
  fluidRestriction: 'No', fluidLimit: '', npoRemarks: '', notes: '', sigName: '', chartDate: ''
});

/** Parse the assessment JSON saved on an order, tolerating missing / older fields. */
export function parseAssessment(json: string | null | undefined): Assessment {
  let j: Record<string, unknown> = {};
  try { j = JSON.parse(json || '{}') ?? {}; } catch { /* keep blank */ }
  const a = { ...blankAssessment(), ...(j as Partial<Assessment>) };
  if (!Array.isArray(a.history)) a.history = [];
  if (!Array.isArray(a.giSymptoms)) a.giSymptoms = [];
  return a;
}

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** Build the preview from a saved chart (used by the Nurse). */
export function chartToPreview(c: Chart, foods: Food[]): PreviewData {
  const byId = new Map(foods.map(f => [f.id, f]));
  let lastDay = -1;
  let last = '';
  const rows = c.items.map(i => {
    const d = i.dayNumber || 1;
    if (d !== lastDay) { lastDay = d; last = ''; }
    const f = i.foodItemId != null ? byId.get(i.foodItemId) : undefined;
    const meal = i.slot === last ? '' : i.slot; last = i.slot;
    const cost = i.price != null ? rupees(i.price) : (f ? rupees(f.price) : '—');
    return { day: d, meal, code: i.foodCode ?? '', name: i.foodName, cost, qty: String(i.quantity), unit: i.unit, cal: i.calories, instruction: i.instruction, revised: !!i.isRevised };
  });
  return {
    npo: c.mode === 'Npo', modeLabel: c.modeLabel, subType: c.dietName ?? c.subType ?? '',
    costCategory: c.division ?? '', a: parseAssessment(c.assessmentJson), rows
  };
}

/** Read-only diet summary: same sections and fields in the Dietitian "Preview" and the Nurse "Confirmation" screens. */
@Component({
  selector: 'app-chart-preview',
  template: `
  @let d = data();
  <div class="flex flex-col gap-5 text-sm">
    @for (g of groups(); track g.title) {
      <div>
        <p class="font-bold text-slate-900 mb-2">{{ g.title }}</p>
        <div class="grid grid-cols-2 gap-x-5 gap-y-2.5">
          @for (r of g.rows; track r[0]) {
            <div class="flex items-start justify-between pb-2 border-b border-slate-100">
              <span class="text-slate-500 text-xs">{{ r[0] }}</span>
              <span class="font-semibold text-slate-900 text-xs text-right ml-2">{{ r[1] }}</span>
            </div>
          }
        </div>
      </div>
    }

    @if (!d.npo) {
      <div class="flex flex-col gap-3">
        <div class="flex items-center gap-2">
          <span class="font-bold text-slate-900">Menu Plan</span>
          <span class="text-xs bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-full">{{ totalKcal() }} kcal</span>
        </div>
        @for (dg of dayGroups(); track dg.day) {
          <div class="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto overflow-y-hidden">
            @if (dayGroups().length > 1 || dg.hasDay) {
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Day {{ dg.day }}</span>
                <span class="text-emerald-700">{{ dg.kcal }} kcal</span>
              </div>
            }
            <table class="w-full text-xs">
              <thead class="bg-slate-50 border-b border-slate-200"><tr>
                @for (h of heads(); track h) { <th class="text-left px-3 py-2 font-semibold text-slate-500 whitespace-nowrap">{{ h }}</th> }
              </tr></thead>
              <tbody class="divide-y divide-slate-100">
                @for (r of dg.rows; track $index) {
                  <tr>
                    <td class="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">{{ r.meal }}</td>
                    <td class="px-3 py-2 text-slate-600">{{ r.code || '—' }}</td>
                    <td class="px-3 py-2 text-slate-900">{{ r.name }} @if (r.revised) { <span class="chip bg-amber-50 text-amber-700 border-amber-200 ml-1">Revised</span> }</td>
                    <td class="px-3 py-2 text-slate-600 whitespace-nowrap">{{ r.cost }}</td>
                    @if (!d.hideQty) {
                      <td class="px-3 py-2 text-slate-600">{{ r.qty || '—' }}</td>
                      <td class="px-3 py-2 text-slate-600">{{ r.unit }}</td>
                    }
                    <td class="px-3 py-2 font-semibold text-slate-700">{{ r.cal ? (kcalUnit() ? r.cal + ' kcal' : r.cal) : '—' }}</td>
                    <td class="px-3 py-2 text-slate-500">{{ r.instruction || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @empty {
          <div class="border border-slate-200 rounded-xl px-3 py-4 text-center text-xs text-slate-400">No menu items entered</div>
        }
      </div>
    }

    @if (d.a.notes) {
      <div>
        <p class="font-semibold text-slate-800 mb-1">Dietitian Notes &amp; Recommendations</p>
        <p class="text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 whitespace-pre-wrap">{{ d.a.notes }}</p>
      </div>
    }
    <div class="flex justify-between text-xs text-slate-400 pt-2 border-t border-slate-100">
      <span>Signed by: <span class="font-semibold text-slate-700">{{ d.a.sigName || '—' }}</span></span>
      <span>Date: {{ d.a.chartDate || '—' }}</span>
    </div>
  </div>`
})
export class ChartPreviewComponent {
  data = input.required<PreviewData>();
  kcalUnit = input(false);
  heads = computed(() => this.data().hideQty ? ['Meal', 'Food Item ID', 'Food Item', 'Cost', 'kcal', 'Instructions'] : ['Meal', 'Food Item ID', 'Food Item', 'Cost', 'Qty', 'Unit', 'kcal', 'Instructions']);
  totalKcal = computed(() => this.data().rows.reduce((s, r) => s + (Number(r.cal) || 0), 0));
  dayGroups = computed(() => {
    const map = new Map<number, { day: number; hasDay: boolean; rows: PreviewRow[]; kcal: number }>();
    for (const r of this.data().rows) {
      const day = r.day ?? 1;
      let g = map.get(day);
      if (!g) { g = { day, hasDay: r.day != null, rows: [], kcal: 0 }; map.set(day, g); }
      g.rows.push(r);
      g.kcal += Number(r.cal) || 0;
    }
    return [...map.values()].sort((a, b) => a.day - b.day);
  });

  groups = computed<{ title: string; rows: [string, string][] }[]>(() => {
    const d = this.data(), a = d.a;
    const join = (x: string[]) => x.join(', ') || '—';
    const dietary: [string, string][] = [
      ['Food Preference', a.foodPref || '—'], ['Food Allergy', a.allergy || '—'], ['Drug Allergy', a.drugAllergy || '—'], ['Feeding Mode', d.modeLabel],
      ['Sub-type', d.subType || '—'], ['Cost Category', d.costCategory || 'N/A']
    ];
    if (d.npo) dietary.push(['NPO Remarks', a.npoRemarks || '—']);
    dietary.push(['Appetite', a.appetite || '—'], ['Appetite Change', a.appetiteChange || '—'],
      ['Fluid Restriction', a.fluidRestriction === 'Yes' ? `Yes – ${a.fluidLimit}` : (a.fluidRestriction || '—')]);
    const all: { title: string; rows: [string, string][] }[] = [
      { title: 'Anthropometric Assessment', rows: [['Height', a.height ? `${a.height} cm` : '—'], ['Weight', a.weight ? `${a.weight} kg` : '—'], ['BMI', a.bmiText || '—'], ['IBW', a.ibwText || '—']] },
      { title: 'Clinical Assessment', rows: [
        ['Primary Diagnosis', a.diagnosis || '—'], ['Medical History', join(a.history)], ['History Remarks', a.historyRemarks || '—'],
        ['On Medication', a.onMedication || '—'], ['GI Symptoms', join(a.giSymptoms)], ['Functional Status', a.functional || '—'], ['Functional Notes', a.functionalNotes || '—']] },
      { title: 'Dietary Assessment', rows: dietary }
    ];
    if (!d.changedOnly) return all;
    // preview of today's entries: no doctor-supplied rows, and only fields that carry a value
    const doctorRows = new Set(['Feeding Mode', 'Sub-type', 'Cost Category']);
    return all.map(g => ({ title: g.title, rows: g.rows.filter(r => !doctorRows.has(r[0]) && r[1] !== '—') as [string, string][] })).filter(g => g.rows.length > 0);
  });
}
