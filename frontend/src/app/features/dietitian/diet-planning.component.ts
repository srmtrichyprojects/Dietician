import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmService } from '../../core/confirm.service';
import { NavService } from '../../core/nav.service';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';
import { Assessment, Chart, Food, LabTest, LabTestPriority, LabTestReportFile, Patient, PlanItemInput, PlanningMode, Ward } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { WF_CHIP, WF_LABEL, dateTimeOf, slotKey, wfStatus } from '../../core/util';
import { ChartPreviewComponent, PreviewData, PreviewRow, blankAssessment, parseAssessment, rupees } from '../../shared/chart-preview.component';
import { FoodStatusComponent } from '../../shared/food-status.component';
import { IconComponent } from '../../shared/icon.component';
import { WardSelectComponent } from '../doctor/ward-select.component';
import { DietTableComponent } from './diet-table.component';
import { StatusTrackComponent } from './status-track.component';
import { MODE_FILTERS, STATUS_FILTERS, applyFilters } from './dietitian-filters';

interface Row { foodItemId: number | null; code: string; name: string; itemsSummary: string; price: number; qty: string; unit: string; cal: string; instruction: string; }
// serving start (IST) of every meal; a meal can be edited until then
const SLOT_START: Record<string, [number, number]> = { 'Early Morning': [6, 0], 'Breakfast': [7, 30], 'Mid-Morning': [10, 30], 'Lunch': [12, 30], 'Evening Snack': [16, 0], 'Dinner': [19, 0], 'Bedtime': [21, 30] };
interface Block { slot: string; time: string; items: Row[]; }

const SLOT_DEFS = [
  { slot: 'Early Morning', time: '6:00 am' }, { slot: 'Breakfast', time: '7:30 am' }, { slot: 'Mid-Morning', time: '10:30 am' },
  { slot: 'Lunch', time: '12:30 pm' }, { slot: 'Evening Snack', time: '4:00 pm' }, { slot: 'Dinner', time: '7:00 pm' }, { slot: 'Bedtime', time: '9:30 pm' }
];
const blankRow = (): Row => ({ foodItemId: null, code: '', name: '', itemsSummary: '', price: 0, qty: '1', unit: 'serving', cal: '', instruction: '' });
const freshBlocks = (): Block[] => SLOT_DEFS.map(d => ({ ...d, items: [blankRow()] }));
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function addDaysLabel(isoDate: string, offset: number): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return `${dt.getUTCDate()} ${SHORT_MONTHS[dt.getUTCMonth()]}`;
}

@Component({
  selector: 'app-diet-planning',
  imports: [FormsModule, RouterLink, IconComponent, DietTableComponent, ChartPreviewComponent, FoodStatusComponent, StatusTrackComponent, WardSelectComponent],
  styles: [`.num { width: 1.5rem; height: 1.5rem; border-radius: 9999px; background: #059669; color: #fff; font-size: .75rem; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }`],
  template: `
  @if (!sel()) {
    <!-- ───────── patient picker ───────── -->
    <div class="flex flex-col gap-6">
      <div class="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Diet Planning</h1>
          <p class="text-sm text-slate-500 mt-0.5">{{ listView() === 'status' ? "Today's meal-wise status of every frozen chart" : 'Pick a patient to prescribe the diet chart' }}</p>
        </div>
        @if (listView() === 'patients') {
        <div class="flex items-end gap-3 flex-wrap max-w-full">
          <app-ward-select [(department)]="department" [(ward)]="ward" [wards]="wards()" />
          <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Diet Type</span>
            <select class="input" name="mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">@for (m of modes; track m) { <option [value]="m">{{ m }}</option> }</select></label>
          <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Status</span>
            <select class="input" name="status" [ngModel]="status()" (ngModelChange)="status.set($event)">@for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }</select></label>
          <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Search</span>
            <input class="input w-60" name="q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="UHID, IP No or name…" /></label>
        </div>
        }
      </div>
      <div class="flex items-center gap-1 border-b border-slate-200">
        @for (t of listTabs; track t.key) {
          <button type="button" (click)="setList(t.key)" class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
            [class]="listView() === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">{{ t.label }}</button>
        }
      </div>
      @if (listView() === 'status') {
        <app-status-track [patients]="patients()" (open)="openStatus($event)" />
      } @else {
        <div class="card overflow-hidden">
          <app-diet-table [patients]="filtered()" [empty]="loaded() ? (patient() ? 'Patient not found.' : 'No patients match the selected filters.') : 'Loading…'" (pick)="select($event)" />
        </div>
      }
    </div>
  } @else {
    @let p = sel()!;
    @let o = p.order!;
    <div class="flex flex-col gap-5 max-w-5xl">
      <button type="button" (click)="nav.back('/dietitian/planning')" class="flex items-center gap-1.5 text-sm text-emerald-700 hover:text-emerald-800 font-medium w-fit">
        <app-icon name="back" size="w-4 h-4" /> Back
      </button>

      <div class="card p-5 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div class="flex items-center gap-2"><h1 class="text-xl font-bold text-slate-900">{{ p.name }}</h1><span class="text-sm text-slate-400">{{ p.age }} · {{ p.sex }}</span></div>
          <p class="text-xs text-slate-500 mt-1">{{ p.ipNo }} · {{ p.uhid }} · {{ p.ward }} · {{ p.bed }}</p>
          <p class="text-xs text-slate-500">{{ chart()?.doctorName ?? '—' }} · {{ p.condition }}</p>
        </div>
        <span class="chip text-sm px-4 py-2" [class]="topChip().cls">{{ topChip().text }}</span>
      </div>

      <div class="flex items-center gap-1 border-b border-slate-200">
        @for (t of tabDefs; track t.key) {
          <button type="button" (click)="view.set(t.key)" class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
            [class]="view() === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">{{ t.label }}</button>
        }
      </div>

      @if (view() === 'status') {
        @if (!o.chartPrescribed) {
          <div class="card p-10 text-center">
            <p class="font-semibold text-slate-900">No diet prescribed yet for {{ p.name }}</p>
            <p class="text-sm text-slate-400 mt-1 max-w-md mx-auto">Prepare the diet plan and send it to the nurse. Once the patient confirms and you freeze the menu, its food status will be tracked here.</p>
            <button type="button" class="btn-primary mt-5" (click)="view.set('planning')">Go to Diet Planning</button>
          </div>
        } @else {
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3"><span class="text-sm text-slate-500">Diet status</span><span class="chip" [class]="topChip().cls">{{ wfLabel() }}</span></div>
            <div class="flex flex-wrap items-center gap-2">
              @if (!o.frozen) {
                @if (o.confirmation === 'Declined' && o.declinedQueryId) { <a [routerLink]="['/dietitian/queries', o.declinedQueryId]" class="btn-outline">View Query</a> }
                <button type="button" class="btn-outline" (click)="view.set('planning')">Edit diet menu</button>
                @if (action() === 'freeze') { <button type="button" class="btn-primary" [disabled]="busy()" (click)="freeze()">{{ o.mode === 'Npo' ? 'Freeze & Notify Nurse' : 'Freeze & Send to Kitchen' }}</button> }
              }
              <button type="button" class="btn-primary" (click)="openPreview()">View Diet Summary</button>
            </div>
          </div>
          @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
          @if (notice()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">{{ notice() }}</p> }
          <app-food-status [order]="o" [patientId]="p.id" viewer="dietitian" />
        }
      } @else {
        @if (o.confirmation === 'Declined' && !o.frozen) {
          <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-4">
            <p class="text-sm text-red-700">Queried: the nurse raised a query because the patient declined the {{ divLabel() }} category. Revise the chart, then send it to the nurse again.</p>
            @if (o.declinedQueryId) { <a [routerLink]="['/dietitian/queries', o.declinedQueryId]" class="btn-primary flex-shrink-0 py-1.5 px-4">View query</a> }
          </div>
        }
        @if (!chart()) { <p class="text-sm text-slate-400">Loading chart…</p> }
        @else {
        <div class="flex flex-col gap-5 min-w-0">
          <section class="card">
            <button type="button" (click)="toggleSec('review')" [attr.aria-expanded]="secOpen('review')" class="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 transition-colors" [class.rounded-2xl]="!secOpen('review')" [class.rounded-t-2xl]="secOpen('review')">
              <span class="flex items-center gap-2.5 font-semibold text-slate-800"><span class="num shrink-0">1</span><span>Doctor's Review</span></span>
              <svg class="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200" [class.rotate-180]="secOpen('review')" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
            @if (secOpen('review')) {
              <div class="px-5 pb-5 pt-4 border-t border-slate-100">
<div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div><p class="text-xs text-slate-400">Patient type</p><p class="font-semibold text-slate-800">{{ chart()!.patientType }}</p></div>
              <div><p class="text-xs text-slate-400">Feeding mode</p><p class="font-semibold text-slate-800">{{ chart()!.modeLabel }}</p></div>
              <div><p class="text-xs text-slate-400">{{ chart()!.mode === 'Oral' ? 'Diet type' : chart()!.mode === 'Npo' ? 'NPO reason' : 'Feeding type' }}</p><p class="font-semibold text-slate-800">{{ chart()!.dietName ?? chart()!.subType }}</p></div>
              <div><p class="text-xs text-slate-400">Cost category</p><p class="font-semibold text-slate-800">{{ chart()!.mode === 'Oral' ? divLabel() : 'N/A' }}</p></div>
              <div><p class="text-xs text-slate-400">Duration</p><p class="font-semibold text-slate-800">{{ chart()!.days }} days</p></div>
              <div><p class="text-xs text-slate-400">Clinical notes</p><p class="font-semibold text-slate-800">{{ chart()!.clinicalNotes || '—' }}</p></div>
              @if (chart()!.remarks) { <div class="sm:col-span-3"><p class="text-xs text-slate-400">Doctor's remarks</p><p class="text-slate-700">{{ chart()!.remarks }}</p></div> }
            </div>
          
              </div>
            }
          </section>

          <section class="card">
            <button type="button" (click)="toggleSec('assess')" [attr.aria-expanded]="secOpen('assess')" class="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 transition-colors" [class.rounded-2xl]="!secOpen('assess')" [class.rounded-t-2xl]="secOpen('assess')">
              <span class="flex items-center gap-2.5 font-semibold text-slate-800"><span class="num shrink-0">2</span><span>Dietary Assessment</span></span>
              <svg class="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200" [class.rotate-180]="secOpen('assess')" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
            @if (secOpen('assess')) {
              <div class="px-5 pb-5 pt-4 border-t border-slate-100">
<fieldset [disabled]="locked()" class="flex flex-col gap-0 divide-y divide-slate-100 min-w-0 border-0 p-0 m-0">
<!-- 2 anthropometric -->
          <div class="flex flex-col gap-3 pt-5 first:pt-0">
            <h3 class="text-sm font-bold text-slate-700">Anthropometric</h3>
            <div class="grid grid-cols-4 gap-4">
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Height (cm) *</span><input class="input" type="number" min="30" max="260" name="h" [(ngModel)]="f.height" /></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Weight (kg) *</span><input class="input" type="number" min="2" max="400" name="w" [(ngModel)]="f.weight" /></label>
              <div class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">BMI</span><div class="input bg-slate-50 text-slate-700">{{ bmiText() }}</div></div>
              <div class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">IBW</span><div class="input bg-slate-50 text-slate-700">{{ ibwText() }}</div></div>
            </div>
          </div>

          <!-- 3 clinical -->
          <div class="flex flex-col gap-4 pt-5 first:pt-0">
            <h3 class="text-sm font-bold text-slate-700">Clinical</h3>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Primary diagnosis *</span><input class="input" name="dx" [(ngModel)]="f.diagnosis" /></label>
            <div><p class="text-xs font-semibold text-slate-500 mb-2">Medical history</p>
              <div class="flex flex-wrap gap-2">@for (x of historyOpts; track x) {
                <label class="flex items-center gap-2 text-sm border rounded-xl px-3 py-1.5 cursor-pointer" [class]="f.history.includes(x) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600'">
                  <input type="checkbox" class="accent-emerald-600" [checked]="f.history.includes(x)" (change)="toggle(f.history, x)" />{{ x }}</label> }</div></div>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">History remarks</span><input class="input" name="hr" [(ngModel)]="f.historyRemarks" /></label>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">On medication</span><input class="input" name="med" [(ngModel)]="f.onMedication" placeholder="e.g. Metformin 500 mg, Amlodipine 5 mg" /></label>
            <div><p class="text-xs font-semibold text-slate-500 mb-2">GI symptoms</p>
              <div class="flex flex-wrap gap-2">@for (x of giOpts; track x) {
                <label class="flex items-center gap-2 text-sm border rounded-xl px-3 py-1.5 cursor-pointer" [class]="f.giSymptoms.includes(x) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600'">
                  <input type="checkbox" class="accent-emerald-600" [checked]="f.giSymptoms.includes(x)" (change)="toggle(f.giSymptoms, x)" />{{ x }}</label> }</div></div>
            <div class="grid grid-cols-2 gap-4">
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Functional status</span>
                <select class="input" name="fn" [(ngModel)]="f.functional"><option value="">Select…</option>@for (x of functionalOpts; track x) { <option [value]="x">{{ x }}</option> }</select></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Functional notes</span><input class="input" name="fnn" [(ngModel)]="f.functionalNotes" /></label>
            </div>
          </div>

          <!-- 4 dietary -->
          <div class="flex flex-col gap-4 pt-5 first:pt-0">
            <h3 class="text-sm font-bold text-slate-700">Dietary</h3>
            <div><p class="text-xs font-semibold text-slate-500 mb-2">Food preference *</p>
              <div class="flex flex-wrap gap-2">@for (x of foodPrefs; track x) {
                <button type="button" (click)="f.foodPref = x" class="text-sm border rounded-xl px-4 py-1.5 transition-colors" [class]="f.foodPref === x ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'">{{ x }}</button> }</div></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Food allergy</span><input class="input" name="al" [(ngModel)]="f.allergy" placeholder="None known" /></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Drug allergy</span><input class="input" name="dal" [(ngModel)]="f.drugAllergy" placeholder="None known" /></label>
            </div>
            @if (chart()!.mode === 'Npo') {
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">NPO remarks *</span><textarea class="input resize-none" rows="2" name="npo" [(ngModel)]="f.npoRemarks"></textarea></label>
            }
            <div class="grid grid-cols-2 gap-4">
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Appetite *</span>
                <select class="input" name="ap" [(ngModel)]="f.appetite">@for (x of appetiteOpts; track x) { <option [value]="x">{{ x }}</option> }</select></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Appetite change</span><input class="input" name="apc" [(ngModel)]="f.appetiteChange" /></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Fluid restriction</span>
                <select class="input" name="fr" [(ngModel)]="f.fluidRestriction"><option value="No">No</option><option value="Yes">Yes</option></select></label>
              @if (f.fluidRestriction === 'Yes') {
                <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Fluid limit *</span>
                  <select class="input" name="fl" [(ngModel)]="f.fluidLimit"><option value="">Select…</option>@for (x of fluidLimits; track x) { <option [value]="x">{{ x }}</option> }</select></label>
              }
            </div>
          </div>

          </fieldset>
              </div>
            }
          </section>

          <section class="card">
            <button type="button" (click)="toggleSec('lab')" [attr.aria-expanded]="secOpen('lab')" class="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 transition-colors" [class.rounded-2xl]="!secOpen('lab')" [class.rounded-t-2xl]="secOpen('lab')">
              <span class="flex items-center gap-2.5 font-semibold text-slate-800"><span class="num shrink-0">3</span><span>Lab Records</span>@if (newLabCount() > 0) { <span class="chip bg-red-50 text-red-600 border-red-200 text-[11px]">New ({{ newLabCount() }})</span> }</span>
              <svg class="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200" [class.rotate-180]="secOpen('lab')" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
            @if (secOpen('lab')) {
              <div class="px-5 pb-5 pt-4 border-t border-slate-100">
@if (sortedLabTests().length === 0) {
              <p class="text-sm text-slate-400">No lab tests requested</p>
            } @else {
              <div class="border border-slate-200 rounded-xl overflow-x-auto overflow-y-hidden">
                <table class="w-full text-sm">
                  <thead><tr class="bg-slate-50 border-b border-slate-200">
                    <th class="th">Ordered at</th><th class="th">Order No</th><th class="th">Test name</th><th class="th">Instruction</th><th class="th">Priority</th><th class="th">Status</th><th class="th">Report</th>
                  </tr></thead>
                  <tbody class="divide-y divide-slate-100">
                    @for (t of sortedLabTests(); track t.id) {
                      <tr class="hover:bg-slate-50 transition-colors">
                        <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{{ stamp(t.requestedAtUtc) }}</td>
                        <td class="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{{ t.orderCode }}</td>
                        <td class="px-4 py-3 font-semibold text-slate-800">{{ t.testName }}@if (t.isMandatory) {<span class="text-red-600">*</span>}</td>
                        <td class="px-4 py-3 text-slate-600">{{ t.instruction || '—' }}</td>
                        <td class="px-4 py-3 whitespace-nowrap"><span class="chip" [class]="priorityChip(t.priority)">{{ t.priority }}</span></td>
                        <td class="px-4 py-3 whitespace-nowrap"><span class="chip" [class]="t.status === 'Reported' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ t.status }}</span></td>
                        <td class="px-4 py-3">
                          @if (t.status === 'Reported' && t.reportFiles.length) {
                            <div class="flex flex-col gap-1">
                              @for (f of t.reportFiles; track f.id) {
                                <a href="#" (click)="$event.preventDefault(); downloadLabReport(f)" class="text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ f.fileName }}</a>
                              }
                            </div>
                          } @else { <span class="text-slate-400">—</span> }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          
              </div>
            }
          </section>

          <!-- 5 menu plan -->
          @if (chart()!.mode !== 'Npo') {
            <section class="card p-5 flex flex-col gap-4">
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-2">
                  <span class="num shrink-0">4</span><h2 class="font-semibold text-slate-800">Menu Plan</h2>
                  <span class="text-xs bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-full">Day {{ selectedDay() }} · {{ dayKcal() }} kcal</span>
                </div>
                <div class="flex items-center gap-3 flex-wrap">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold text-slate-500">Planning mode</span>
                    <select class="input py-1.5 text-sm" name="planningMode" [ngModel]="planningMode()" [disabled]="o.frozen || o.chartPrescribed || busy()" (ngModelChange)="changePlanningMode($event)"
                      [title]="o.chartPrescribed ? 'Planning mode is locked after the first save' : dayByDayOnly() ? 'ICU and Post Surgery patients are planned day by day' : ''">
                      <option value="FullDuration" [disabled]="dayByDayOnly()">Full course</option>
                      <option value="DayByDay">Day by day</option>
                    </select>
                  </div>
                  <span class="text-xs text-slate-400">Total plan: {{ totalKcal() }} kcal</span>
                </div>
              </div>
              <div class="flex items-center gap-1 border-b border-slate-200 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                @for (dt of dayTabs(); track dt.day) {
                  <button type="button" (click)="selectedDay.set(dt.day)"
                    class="px-3.5 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors flex items-center gap-1.5"
                    [class]="selectedDay() === dt.day ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40' : dt.isCurrent ? 'border-emerald-300 text-emerald-700 bg-emerald-50/20 hover:text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'">
                    <span>Day {{ dt.day }}</span>
                    <span class="text-xs font-normal" [class]="selectedDay() === dt.day ? 'text-emerald-600' : 'text-slate-400'">· {{ dt.dateLabel }}</span>
                    @if (dt.isCurrent) { <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Today</span> }
                    @if (dt.locked) { <span title="Locked" aria-label="Locked">🔒</span> }
                  </button>
                }
              </div>
              @if (planningMode() === 'FullDuration' && chart()!.days > 1) {
                <p class="text-xs text-slate-500 -mt-1">Full course: you can prescribe every day, but only today's day is sent to the nurse and kitchen. Other days are saved as drafts and sent on their own day.</p>
              } @else if (planningMode() === 'DayByDay') {
                <p class="text-xs text-slate-500 -mt-1">Day by day: only today's day can be prescribed. Other days stay locked.</p>
              }
              <fieldset [disabled]="menuLocked()" class="flex flex-col gap-4 min-w-0 border-0 p-0 m-0">
              @for (b of currentBlocks(); track b.slot) {
                @let lockedSlot = slotDisabled(selectedDay(), b.slot);
                <div class="border border-slate-200 rounded-xl overflow-hidden">
                  <div class="px-4 py-2.5 bg-slate-50 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="font-semibold text-sm text-slate-800">{{ b.slot }} <span class="text-xs font-normal text-slate-400">· serves {{ b.time }}</span></span>
                      @if (slotLockHint(selectedDay(), b.slot); as lh) {
                        <span class="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5 flex items-center gap-1">🔒 {{ lh }}</span>
                      } @else if (slotEditHint(selectedDay(), b.slot); as eh) {
                        <span class="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">{{ eh }}</span>
                      }
                    </div>
                    @if (!lockedSlot) {
                      <button type="button" class="text-xs font-semibold text-emerald-700 hover:text-emerald-900" (click)="b.items.push(blankRow())">+ Add item</button>
                    }
                  </div>
                  <fieldset [disabled]="lockedSlot" class="p-3 flex flex-col gap-2 min-w-0 border-0 m-0">
                    @for (r of b.items; track r; let i = $index) {
                      <div class="grid gap-2 items-start" style="grid-template-columns: .9fr 2fr .9fr 1.8fr auto">
                        <select class="input py-1.5 font-mono" [ngModel]="r.foodItemId" (ngModelChange)="onPick(r, $event)" name="k{{ selectedDay() }}{{ b.slot }}{{ i }}" aria-label="Food ID">
                          <option [ngValue]="null">Food ID</option>
                          @if (r.foodItemId !== null && !hasFood(r.foodItemId)) { <option [ngValue]="r.foodItemId">{{ r.code || '—' }}</option> }
                          @for (x of foods(); track x.id) { <option [ngValue]="x.id">{{ x.code }}</option> }
                        </select>
                        <select class="input py-1.5" [ngModel]="r.foodItemId" (ngModelChange)="onPick(r, $event)" name="n{{ selectedDay() }}{{ b.slot }}{{ i }}" aria-label="Food item">
                          <option [ngValue]="null">Select food item</option>
                          @if (r.foodItemId !== null && !hasFood(r.foodItemId)) { <option [ngValue]="r.foodItemId">{{ r.name }}</option> }
                          @for (x of foods(); track x.id) { <option [ngValue]="x.id">{{ x.name }}</option> }
                        </select>
                        <div class="relative">
                          <input class="input py-1.5 pr-9" type="number" min="0" [(ngModel)]="r.cal" name="c{{ selectedDay() }}{{ b.slot }}{{ i }}" placeholder="0" aria-label="Calories" />
                          <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">kcal</span>
                        </div>
                        <input class="input py-1.5" [(ngModel)]="r.instruction" name="i{{ selectedDay() }}{{ b.slot }}{{ i }}" placeholder="Instruction" aria-label="Instruction" />
                        <button type="button" class="text-slate-400 hover:text-red-600 pt-2" aria-label="Remove item" (click)="remove(b, i)"><app-icon name="x" size="w-4 h-4" /></button>
                      </div>
                      @if (r.itemsSummary || costOf(r)) {
                        <p class="text-[11px] text-slate-500 -mt-1 ml-1">
                          @if (r.itemsSummary) { <span>{{ r.itemsSummary }}</span> }
                          @if (r.itemsSummary && costOf(r)) { <span> · </span> }
                          @if (costOf(r)) { <span class="font-semibold text-slate-700">{{ costOf(r) }}</span> }
                        </p>
                      }
                    }
                  </fieldset>
                </div>
              }
              </fieldset>
              @if (o.frozen && !revising() && canEditDay(selectedDay())) {
                <div class="flex justify-end pt-1">
                  @if (selectedDay() === curDay()) {
                    <button type="button" class="btn-primary" [disabled]="busy()" (click)="saveDay(selectedDay(), true)">Send Day {{ selectedDay() }} to nurse &amp; kitchen</button>
                  } @else {
                    <button type="button" class="btn-outline" [disabled]="busy()" (click)="saveDay(selectedDay(), false)">Save Day {{ selectedDay() }} as draft</button>
                  }
                </div>
              }
            </section>
          }

          <!-- 6 notes + sign -->
          <fieldset [disabled]="locked()" class="flex flex-col gap-5 min-w-0 border-0 p-0 m-0">
          <section class="card p-5 flex flex-col gap-4">
            <div class="flex items-center gap-2.5"><span class="num shrink-0">5</span><h2 class="font-semibold text-slate-800">Notes &amp; sign-off</h2></div>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Dietitian notes &amp; recommendations</span><textarea class="input resize-none" rows="3" name="nt" [(ngModel)]="f.notes"></textarea></label>
            <div class="grid grid-cols-2 gap-4">
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Signed by *</span><input class="input" name="sg" [(ngModel)]="f.sigName" /></label>
              <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Date</span><input class="input" type="date" name="dt" [(ngModel)]="f.chartDate" /></label>
            </div>
          </section>
          </fieldset>
        </div>

        @if (tried() && errors().length) {
          <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p class="font-semibold mb-1">Please fix the following:</p>
            <ul class="list-disc ml-5">@for (e of errors(); track e) { <li>{{ e }}</li> }</ul>
          </div>
        }
        @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
        @if (notice()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">{{ notice() }}</p> }

        <div class="flex items-center justify-end gap-3 pb-6">
          <button type="button" class="btn-outline" (click)="openPreview()">Preview</button>
          @switch (action()) {
            @case ('send') {
              <button type="button" class="btn-outline" [disabled]="busy()" (click)="save(false)">Save draft</button>
              <button type="button" class="btn-primary" [disabled]="busy()" (click)="save(true)">Send to Nurse</button>
            }
            @case ('resend') { <button type="button" class="btn-primary" [disabled]="busy()" (click)="save(true)">Send revised chart to Nurse</button> }
            @case ('save') { <button type="button" class="btn-primary" [disabled]="busy()" (click)="save(false)">Save Plan</button> }
            @default {
              @if (action() === 'freezed') { <span class="chip bg-slate-100 text-slate-500 border-slate-200 text-sm px-4 py-2">Freezed · Sent to kitchen</span> }
              @if (action() === 'waiting' && !revising()) { <button type="button" class="btn-primary" disabled>Sent to Nurse · Awaiting nurse reply</button> }
              @if (canRevise()) {
                @if (!revising()) {
                  <button type="button" class="btn-outline" [disabled]="busy() || (o.frozen && o.currentDay == null)" [title]="o.frozen && o.currentDay == null ? 'Past order cannot be revised' : 'Edit the fields and the menu'" (click)="startRevise()">Revise</button>
                } @else {
                  <button type="button" class="btn-outline" [disabled]="busy()" (click)="cancelRevise()">Cancel</button>
                  <button type="button" class="btn-primary" [disabled]="busy()" (click)="saveRevision()">Save revision</button>
                }
              }
              @if (action() === 'freeze' && !revising()) {
                <button type="button" class="btn-primary" [disabled]="busy()" (click)="freeze()">{{ o.mode === 'Npo' ? 'Freeze & Notify Nurse' : 'Freeze & Send to Kitchen' }}</button>
              }
            }
          }
        </div>
        }
      }
    </div>
  }

  @if (preview(); as pv) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4" (click)="preview.set(null)">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden fade-in" style="max-height:88vh" (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 class="font-bold text-slate-900">Diet Summary Preview</h3>
          <button type="button" class="text-slate-400 hover:text-slate-600" aria-label="Close" (click)="preview.set(null)"><app-icon name="x" /></button>
        </div>
        <div class="px-6 py-5 overflow-y-auto"><app-chart-preview [data]="pv" [kcalUnit]="true" /></div>
        <div class="px-6 py-4 border-t border-slate-100 flex justify-end"><button type="button" class="btn-outline" (click)="preview.set(null)">Close</button></div>
      </div>
    </div>
  }`
})
export class DietPlanningComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);
  private auth = inject(AuthService);
  private confirm = inject(ConfirmService);
  nav = inject(NavService);

  /** route query params (?patient=12&tab=status) */
  patient = input<string>();
  tab = input<string>();
  /** ?list=status → the all-patients Status Track tab of the picker */
  list = input<string>();

  historyOpts = ['Diabetes Mellitus', 'AKI / CKD', 'Heart Disease', 'Liver Disease', 'Hypertension', 'Thyroid Disorder', 'Others'];
  giOpts = ['Diarrhoea', 'Vomiting', 'Constipation', 'Nausea', 'Loss of Appetite', 'Dysphagia', 'Bloating', 'Others'];
  functionalOpts = ['Normal — no dysfunction', 'Suboptimal — some reduced activity', 'Bed-ridden — bedridden most of the time'];
  foodPrefs = ['Vegetarian', 'Non-Vegetarian', 'Eggetarian', 'Vegan'];
  appetiteOpts = ['Normal', 'Increased', 'Decreased', 'Poor', 'Anorexia'];
  unitOpts = ['g', 'ml', 'cup', 'bowl', 'pcs', 'tbsp', 'tsp', 'serving', 'bag'];
  fluidLimits = ['1.5 L/day', '1.2 L/day', '1 L/day', '800 ml/day'];
  modes = MODE_FILTERS; statuses = STATUS_FILTERS;
  tabDefs = [{ key: 'planning' as const, label: 'Diet Planning' }, { key: 'status' as const, label: 'Status Track' }];
  listTabs = [{ key: 'patients' as const, label: 'Patient List' }, { key: 'status' as const, label: 'Status Track' }];
  blankRow = blankRow;
  stamp = dateTimeOf;
  listView = computed<'patients' | 'status'>(() => this.list() === 'status' ? 'status' : 'patients');

  // picker
  department = signal('all'); ward = signal('all'); mode = signal('All'); status = signal('All'); q = signal('');
  patients = signal<Patient[]>([]);
  wards = signal<Ward[]>([]);
  foods = signal<Food[]>([]);
  loaded = signal(false);
  filtered = computed(() => applyFilters(this.patients(), this.department(), this.ward(), this.mode(), this.status(), this.q()));

  // selected patient
  sel = computed(() => { const id = this.patient(); return id ? this.patients().find(p => String(p.id) === id && p.order) ?? null : null; });
  chart = signal<Chart | null>(null);
  labTests = signal<LabTest[]>([]);
  sortedLabTests = computed(() => {
    const rank: Record<LabTestPriority, number> = { High: 0, Low: 1 };
    return [...this.labTests()].sort((a, b) => rank[a.priority] - rank[b.priority] || a.sortOrder - b.sortOrder || a.id - b.id);
  });
  view = signal<'planning' | 'status'>('planning');

  // form (plain objects, bound with ngModel)
  f: Assessment = blankAssessment();
  dayBlocks: Record<number, Block[]> = { 1: freshBlocks() };
  selectedDay = signal(1);
  planningMode = signal<PlanningMode>('FullDuration');
  private blocksVersion = signal(0);
  private filledFor: number | null = null;
  /** the assessment as last saved (what "changed today" is measured against) */
  private base: Assessment = blankAssessment();

  dayTabs = computed(() => {
    this.blocksVersion();
    const c = this.chart();
    const cur = this.sel()?.order?.currentDay;
    if (!c) return [];
    return Array.from({ length: Math.max(1, c.days) }, (_, idx) => {
      const day = idx + 1;
      const hasItems = (this.dayBlocks[day] ?? []).some(b => b.items.some(r => r.name.trim()));
      return { day, dateLabel: addDaysLabel(c.startDate, idx), isCurrent: cur === day, hasItems, locked: this.dayLocked(day) };
    });
  });

  currentBlocks(): Block[] {
    const d = this.selectedDay();
    return this.dayBlocks[d] ?? (this.dayBlocks[d] = freshBlocks());
  }

  // numbered accordions (closed by default)
  private openSecs = signal<Set<string>>(new Set());
  secOpen = (k: string) => this.openSecs().has(k);
  toggleSec(k: string) {
    const next = new Set(this.openSecs());
    if (next.has(k)) next.delete(k); else next.add(k);
    this.openSecs.set(next);
    if (k === 'lab' && next.has(k)) this.markLabsSeen();
  }
  newLabCount = computed(() => this.labTests().filter(t => t.isNew).length);
  /** opening the Lab Records dropdown clears the red "New" badge */
  private markLabsSeen() {
    const pid = this.sel()?.id; if (!pid || this.newLabCount() === 0) return;
    this.api.markLabSeen(pid).subscribe({ next: () => this.labTests.update(l => l.map(t => ({ ...t, isNew: false }))), error: () => {} });
  }

  tried = signal(false); busy = signal(false); error = signal(''); notice = signal('');
  revising = signal(false);
  preview = signal<PreviewData | null>(null);

  private orderKey = computed(() => { const o = this.sel()?.order; return o ? `${o.orderId}|${o.chartPrescribed}|${o.confirmation}|${o.frozen}|${o.currentVersion}` : ''; });

  /** Assessment fields: editable while prescribing for the first time; read-only after the first save until the dietitian clicks Revise. */
  locked = computed(() => {
    const o = this.sel()?.order; if (!o) return true;
    if (o.mode === 'Npo') return o.chartPrescribed || o.frozen;       // sent to the nurse, waiting for the acknowledgement
    if (!o.chartPrescribed) return false;                              // first-time prescribing (draft or not saved yet)
    if (o.mode === 'Oral' && o.confirmation === 'Declined' && !o.frozen) return false;   // patient declined: revise and send again
    return !this.revising();
  });

  /** ICU and Post Surgery patients are always planned day by day. */
  dayByDayOnly = computed(() => { const t = this.sel()?.order?.patientType; return t === 'Icu' || t === 'PostSurgery'; });

  /** Revise is available at every status once the chart was saved for the first time. */
  canRevise = computed(() => {
    const o = this.sel()?.order;
    return !!o && o.mode !== 'Npo' && o.chartPrescribed && !(o.mode === 'Oral' && o.confirmation === 'Declined' && !o.frozen);
  });

  isPastDay = (day: number) => {
    const cur = this.sel()?.order?.currentDay;
    return cur == null || day < cur;
  };
  private nowTick = signal(Date.now());
  private mealForSlot = (day: number, slot: string) =>
    this.sel()?.order?.meals.find(x => x.day === day && slotKey(x.slot) === slotKey(slot));
  /** a day of a frozen day-by-day plan that has not been prescribed yet (no meals released to the kitchen) */
  dayUnplanned = (day: number) => !(this.sel()?.order?.meals ?? []).some(m => m.day === day);
  isSlotDispatched = (day: number, slot: string) => {
    const m = this.mealForSlot(day, slot);
    return !!m && ['Dispatched', 'Delivered', 'Received'].includes(m.stage);
  };
  /** serving start of a meal (UTC ms): the dietitian can edit the meal until then */
  private slotStartMs = (day: number, slot: string) => {
    const m = this.mealForSlot(day, slot);
    if (m?.lockedAtUtc) return new Date(m.lockedAtUtc).getTime();
    const sd = this.chart()?.startDate; const t = SLOT_START[slot];
    if (!sd || !t) return Infinity;
    const [y, mo, d] = sd.split('-').map(Number);
    return Date.UTC(y, mo - 1, d + day - 1, t[0], t[1]) - 5.5 * 3600 * 1000;   // IST → UTC
  };
  /** the serving time of this meal has started */
  isWindowOver = (day: number, slot: string) => !!this.sel()?.order?.frozen && this.nowTick() >= this.slotStartMs(day, slot);
  isSlotLocked = (day: number, slot: string) => this.isSlotDispatched(day, slot) || this.isWindowOver(day, slot);
  slotLockHint = (day: number, slot: string) =>
    this.sel()?.order?.frozen && this.isPastDay(day) ? 'Past day'
      : this.isSlotDispatched(day, slot) ? 'Locked – already dispatched'
      : this.isWindowOver(day, slot) ? 'Locked – serving time has started'
      : '';
  slotEditHint = (day: number, slot: string) => {
    if (!this.sel()?.order?.frozen || !this.mealForSlot(day, slot) || this.isSlotLocked(day, slot)) return '';
    const t = new Date(this.slotStartMs(day, slot)).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    return `Editable until ${t}`;
  };
  /** today's day number (day 1 until the order starts) */
  curDay = computed(() => this.sel()?.order?.currentDay ?? 1);
  /** day-by-day: only today's day is open; full course: only past days are locked (after freeze) */
  dayLocked = (day: number) => {
    const o = this.sel()?.order; if (!o) return true;
    if (o.mode === 'Npo') return true;
    if (this.planningMode() === 'DayByDay') return day !== this.curDay();
    return !!o.frozen && this.isPastDay(day);
  };
  slotDisabled = (day: number, slot: string) => {
    const o = this.sel()?.order;
    if (!o || o.mode === 'Npo') return true;
    if (this.dayLocked(day)) return true;
    if (this.isSlotLocked(day, slot)) return true;
    return this.menuLocked();
  };

  /** a day of a frozen chart that can still be saved on its own: day by day → today only; full course → today (sent) or a later day (draft) */
  canEditDay = (day: number) => {
    const o = this.sel()?.order;
    if (!o || !o.frozen || o.mode === 'Npo' || o.currentDay == null || !this.dayUnplanned(day)) return false;
    return this.planningMode() === 'DayByDay' ? day === o.currentDay : day >= o.currentDay;
  };

  /** Menu: editable for first-time prescribing, in Revise mode, or for a day-by-day day that has not been prescribed yet (menu only). */
  menuLocked = computed(() => {
    const o = this.sel()?.order;
    if (!o || o.mode === 'Npo') return true;
    if (this.revising()) return false;
    if (!o.chartPrescribed) return false;
    if (o.mode === 'Oral' && o.confirmation === 'Declined' && !o.frozen) return false;
    if (o.frozen && this.canEditDay(this.selectedDay())) return false;
    return true;
  });

  action = computed<'freezed' | 'waiting' | 'send' | 'resend' | 'save' | 'freeze'>(() => {
    const o = this.sel()?.order!;
    if (o.frozen) return 'freezed';
    if (o.mode === 'Npo') return o.chartPrescribed ? 'waiting' : 'send';
    if (o.mode === 'Oral') {
      if (!o.chartPrescribed) return 'send';
      if (o.confirmation === 'Pending') return 'waiting';
      if (o.confirmation === 'Declined') return 'resend';
      return 'freeze';
    }
    return o.chartPrescribed ? 'freeze' : 'save';
  });

  topChip = computed(() => {
    const o = this.sel()?.order; if (!o) return { text: '', cls: '' };
    const wf = wfStatus(o);
    if (wf === 'freezed') return { text: o.mode === 'Npo' ? 'Freezed · Acknowledged by nurse' : 'Freezed · Sent to kitchen', cls: WF_CHIP['freezed'] };
    if (wf === 'queried') return { text: 'Queried · Nurse raised a query, revise the chart', cls: WF_CHIP['queried'] };
    if (wf === 'sent') return { text: 'Sent to nurse · Awaiting nurse reply', cls: WF_CHIP['sent'] };
    if (wf === 'yet-to-freeze') return { text: o.mode === 'Oral' ? 'Yet to freeze · Nurse confirmed' : 'Yet to freeze · Plan saved', cls: WF_CHIP['yet-to-freeze'] };
    if (o.frozen && o.planningMode === 'DayByDay' && o.currentDay != null)
      return { text: `Pending · Day ${o.currentDay} plan not saved yet`, cls: WF_CHIP['pending'] };
    return { text: 'Pending · ' + (o.mode === 'Oral' || o.mode === 'Npo' ? 'Chart not sent to the nurse yet' : 'Plan not saved yet'), cls: WF_CHIP['pending'] };
  });

  divLabel = computed(() => ({ Free: 'Free of cost', Payable: 'Payable', Subsidized: 'Subsidized' } as Record<string, string>)[this.chart()?.division ?? ''] ?? '');

  constructor() {
    const timer = setInterval(() => this.nowTick.set(Date.now()), 15000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    this.api.lookups().subscribe(l => this.wards.set(l.wards));
    effect(() => { this.poll.tick(); untracked(() => {
      this.api.patients().subscribe({ next: p => { this.patients.set(p); this.loaded.set(true); }, error: () => this.loaded.set(true) });
      const pid = this.sel()?.id;
      if (pid) this.api.labTests(pid).subscribe({ next: t => this.labTests.set(t), error: () => {} });
    }); });
    effect(() => { this.view.set(this.tab() === 'status' ? 'status' : 'planning'); });
    // (re)load the saved chart whenever the order's workflow state changes
    effect(() => {
      const key = this.orderKey();
      const o = untracked(() => this.sel()?.order);
      const pid = untracked(() => this.sel()?.id);
      if (!key || !o || !pid) { this.openSecs.set(new Set()); this.chart.set(null); this.foods.set([]); this.labTests.set([]); return; }
      untracked(() => {
        this.api.chart(o.orderId).subscribe(c => {
          this.chart.set(c);
          this.api.foods(c.dietName, c.division).subscribe(x => this.foods.set(x));
          if (this.filledFor !== c.orderId) { this.revising.set(false); this.fill(c); this.filledFor = c.orderId; }
          else if (this.locked() && !this.revising()) this.fill(c);   // the saved copy is what is shown while locked
        });
        this.api.labTests(pid).subscribe({ next: t => this.labTests.set(t), error: () => {} });
      });
    });
  }

  // ───────── helpers ─────────
  setList(k: 'patients' | 'status') { void this.router.navigate(['/dietitian/planning'], { queryParams: k === 'status' ? { list: 'status' } : {} }); }
  openStatus(p: Patient) { void this.router.navigate(['/dietitian/planning'], { queryParams: { patient: p.id, tab: 'status' } }); }
  wfLabel = computed(() => { const o = this.sel()?.order; return WF_LABEL[wfStatus(o ?? null)]; });
  select(p: Patient) { void this.router.navigate(['/dietitian/planning'], { queryParams: { patient: p.id } }); }
  toggle(arr: string[], v: string) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
  remove(b: Block, i: number) { b.items.splice(i, 1); if (b.items.length === 0) b.items.push(blankRow()); this.blocksVersion.update(v => v + 1); }
  private foodById = (id: number | null) => id == null ? undefined : this.foods().find(x => x.id === id);
  hasFood = (id: number | null) => id != null && this.foods().some(x => x.id === id);

  /** Food item picked from the dropdown → fill Food ID, unit and kcal. */
  onPick(r: Row, id: number | null) {
    const food = this.foodById(id);
    r.foodItemId = food?.id ?? null;
    r.code = food?.code ?? '';
    r.name = food?.name ?? '';
    r.itemsSummary = food?.itemsSummary ?? '';
    r.price = food?.price ?? 0;
    if (food) {
      r.unit = 'serving';
      if (!r.qty || Number(r.qty) <= 0) r.qty = '1';
      r.cal = String(food.caloriesPerUnit);
    }
    this.blocksVersion.update(v => v + 1);
  }
  /** Food ID typed → auto-select the matching item (and clear it when the ID is not in the catalogue). */
  onCode(r: Row, v: string) {
    r.code = v;
    const food = this.foods().find(x => x.code.toLowerCase() === v.trim().toLowerCase());
    if (food) this.onPick(r, food.id);
    else { r.foodItemId = null; r.name = ''; r.itemsSummary = ''; r.price = 0; }
  }
  codeOf = (r: Row) => this.foodById(r.foodItemId)?.code ?? r.code;
  costOf(r: Row) {
    const f = this.foodById(r.foodItemId);
    if (f) return rupees(f.price);
    return r.name.trim() ? rupees(r.price) : '';
  }

  private hw() { const h = Number(this.f.height), w = Number(this.f.weight); return { h, w }; }
  bmiText() {
    const { h, w } = this.hw(); if (!(h > 0 && w > 0)) return '—';
    const b = w / Math.pow(h / 100, 2);
    return `${b.toFixed(1)} kg/m² · ${b < 18.5 ? 'Underweight' : b < 25 ? 'Normal' : b < 30 ? 'Overweight' : 'Obese'}`;
  }
  ibwText() {
    const { h } = this.hw(); if (!(h > 0)) return '—';
    const ibw = h - (this.sel()?.sex === 'F' ? 105 : 100);
    return ibw > 0 ? `${ibw.toFixed(1)} kg` : '—';
  }
  dayKcal() { return this.currentBlocks().reduce((s, b) => s + b.items.reduce((x, r) => x + (r.name.trim() ? Number(r.cal) || 0 : 0), 0), 0); }
  totalKcal() {
    return Object.values(this.dayBlocks).reduce((s, bs) =>
      s + bs.reduce((sb, b) => sb + b.items.reduce((x, r) => x + (r.name.trim() ? Number(r.cal) || 0 : 0), 0), 0), 0);
  }

  private fill(c: Chart) {
    this.f = parseAssessment(c.assessmentJson);
    this.base = parseAssessment(c.assessmentJson);
    const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    if (!c.chartPrescribed) {
      this.f.sigName = this.f.sigName || (this.auth.user()?.fullName ?? '');
      this.f.chartDate = this.f.chartDate || todayIst;
      if (c.mode === 'Npo') this.f.npoRemarks = this.f.npoRemarks || (c.subType ?? '');
    } else {
      this.f.sigName = this.f.sigName || (this.auth.user()?.fullName ?? '');
      this.f.chartDate = this.f.chartDate || todayIst;
    }
    this.planningMode.set(c.planningMode || 'FullDuration');
    const maxDay = Math.max(1, c.days);
    this.dayBlocks = {};
    for (let d = 1; d <= maxDay; d++) this.dayBlocks[d] = freshBlocks();
    for (const it of c.items) {
      const d = it.dayNumber >= 1 && it.dayNumber <= maxDay ? it.dayNumber : 1;
      const b = this.dayBlocks[d].find(x => x.slot === it.slot); if (!b) continue;
      const row: Row = {
        foodItemId: it.foodItemId, code: it.foodCode ?? '', name: it.foodName,
        itemsSummary: it.itemsSummary ?? '', price: it.price ?? 0,
        qty: String(it.quantity), unit: it.unit || 'serving', cal: String(it.calories), instruction: it.instruction
      };
      if (b.items.length === 1 && !b.items[0].name) b.items[0] = row; else b.items.push(row);
    }
    this.blocksVersion.update(v => v + 1);
    if (this.filledFor !== c.orderId) {
      const cur = this.sel()?.order?.currentDay;
      this.selectedDay.set(cur != null && cur >= 1 && cur <= maxDay ? cur : 1);
    }
  }

  private dayHasItems(day: number): boolean {
    return (this.dayBlocks[day] ?? []).some(b => b.items.some(r => r.name.trim()));
  }

  changePlanningMode(nextMode: PlanningMode) {
    const c = this.chart();
    if (!c || c.frozen || c.chartPrescribed || nextMode === this.planningMode()) return;
    if (nextMode === 'FullDuration' && this.dayByDayOnly()) { this.error.set('ICU and Post Surgery patients are planned day by day.'); return; }
    this.error.set(''); this.notice.set('');
    this.planningMode.set(nextMode);
    if (c.chartPrescribed || this.locked()) {
      this.busy.set(true);
      this.api.setPlanningMode(c.orderId, nextMode).subscribe({
        next: () => {
          this.busy.set(false);
          this.chart.set({ ...c, planningMode: nextMode });
          this.refresh();
        },
        error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
      });
    }
  }

  // ───────── validation / payload ─────────
  errors(): string[] {
    const c = this.chart(); const e: string[] = []; if (!c) return e;
    const { h, w } = this.hw();
    if (!(h >= 30 && h <= 260)) e.push('Enter a valid height (cm).');
    if (!(w >= 2 && w <= 400)) e.push('Enter a valid weight (kg).');
    if (!this.f.diagnosis.trim()) e.push('Primary diagnosis is required.');
    if (!this.f.foodPref) e.push('Choose the food preference.');
    if (this.f.fluidRestriction === 'Yes' && !this.f.fluidLimit) e.push('Choose the fluid limit.');
    if (c.mode === 'Npo') { if (!this.f.npoRemarks.trim()) e.push('NPO remarks are required.'); }
    else {
      const maxDay = Math.max(1, c.days);
      const reqDay = Math.min(this.curDay(), maxDay);
      if (!this.dayHasItems(reqDay)) e.push(`Add at least one menu item for today's day (Day ${reqDay}).`);
    }
    if (!this.f.sigName.trim()) e.push('Signed by is required.');
    return e;
  }

  private items(): PlanItemInput[] {
    const c = this.chart();
    const maxDay = Math.max(1, c?.days ?? 1);
    const out: PlanItemInput[] = [];
    for (let d = 1; d <= maxDay; d++) {
      for (const b of this.dayBlocks[d] ?? []) {
        for (const r of b.items) {
          if (!r.name.trim()) continue;
          out.push({
            dayNumber: d, slot: slotKey(b.slot), foodItemId: r.foodItemId, foodName: r.name.trim(),
            quantity: 1, unit: 'serving',
            calories: Math.round(Number(r.cal) || 0), instruction: r.instruction.trim()
          });
        }
      }
    }
    return out;
  }

  /** Diet-summary preview: only what the dietitian entered / changed today, plus today's day menu. */
  private snapshot(): PreviewData {
    const c = this.chart()!;
    const day = Math.min(this.curDay(), Math.max(1, c.days));
    const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const enteredToday = this.base.chartDate === todayIst;
    const ref = enteredToday ? blankAssessment() : this.base;
    const a: Assessment = { ...this.f };
    const skip = new Set(['bmiText', 'ibwText', 'sigName', 'chartDate']);
    const blank = blankAssessment();
    for (const k of Object.keys(a) as (keyof Assessment)[]) {
      if (skip.has(k)) continue;
      if (JSON.stringify(a[k]) === JSON.stringify(ref[k])) (a as unknown as Record<string, unknown>)[k] = blank[k] === 'Normal' || blank[k] === 'No' ? '' : blank[k];
    }
    if (!a.height && !a.weight) { a.bmiText = '—'; a.ibwText = '—'; } else { a.bmiText = this.bmiText(); a.ibwText = this.ibwText(); }
    const rows: PreviewRow[] = [];
    for (const b of this.dayBlocks[day] ?? []) {
      b.items.filter(r => r.name.trim()).forEach((r, i) => {
        rows.push({
          day, meal: i === 0 ? b.slot : '', code: this.codeOf(r), name: r.name.trim(), cost: this.costOf(r) || '—',
          qty: '', unit: '', cal: Number(r.cal) || 0, instruction: r.instruction
        });
      });
    }
    return { npo: c.mode === 'Npo', modeLabel: c.modeLabel, subType: c.dietName ?? c.subType ?? '', costCategory: this.divLabel(), a, rows, changedOnly: true, hideQty: true };
  }

  openPreview() { this.preview.set(this.snapshot()); }

  async save(sendToNurse: boolean) {
    this.tried.set(true); this.error.set(''); this.notice.set('');
    const mode = this.sel()!.order!.mode;
    const draft = !sendToNurse && (mode === 'Oral' || mode === 'Npo');     // a draft needs no validation and goes to nobody
    if (!draft && this.errors().length) { this.openSecs.update(x => new Set(x).add('assess')); return; }
    const ok = await this.confirm.ask(sendToNurse
      ? { title: 'Send chart to the nurse?', message: mode === 'Npo' ? 'The NPO instruction will be sent to the nurse for acknowledgement.' : 'The nurse will confirm this diet chart with the patient.', confirmText: 'Send' }
      : draft ? { title: 'Save draft?', message: 'The draft stays with you. It is not sent to the nurse.', confirmText: 'Save draft' }
      : { title: 'Save diet plan?', confirmText: 'Save' });
    if (!ok) return;
    const o = this.sel()!.order!;
    const json = JSON.stringify({ ...this.f, bmiText: this.bmiText(), ibwText: this.ibwText() });
    this.busy.set(true);
    this.api.savePlan(o.orderId, this.items(), json, sendToNurse, this.planningMode()).subscribe({
      next: () => {
        this.busy.set(false); this.tried.set(false);
        this.notice.set(sendToNurse ? (mode === 'Npo' ? 'NPO instruction sent to the nurse.' : 'Chart sent to the nurse for confirmation with the patient.') : draft ? 'Draft saved. Send it to the nurse when it is ready.' : 'Plan saved.');
        this.filledFor = o.orderId;
        this.refresh();
      },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  async saveDay(day: number, send = true) {
    this.error.set(''); this.notice.set('');
    const used = (this.dayBlocks[day] ?? []).flatMap(b => b.items.filter(r => r.name.trim()));
    if (used.length === 0) { this.error.set(`Add at least one menu item for Day ${day}.`); return; }
    const ok = await this.confirm.ask(send
      ? { title: `Send Day ${day} diet plan?`, message: 'The nurse and the kitchen will be notified for this day.', confirmText: 'Send day' }
      : { title: `Save Day ${day} as draft?`, message: 'It is saved as a draft and is not sent to the nurse or kitchen. Send it on that day.', confirmText: 'Save draft' });
    if (!ok) return;
    const o = this.sel()!.order!;
    const dayItems: PlanItemInput[] = (this.dayBlocks[day] ?? []).flatMap(b =>
      b.items.filter(r => r.name.trim()).map(r => ({
        dayNumber: day, slot: slotKey(b.slot), foodItemId: r.foodItemId, foodName: r.name.trim(),
        quantity: 1, unit: 'serving',
        calories: Math.round(Number(r.cal) || 0), instruction: r.instruction.trim()
      }))
    );
    this.busy.set(true);
    this.api.saveDay(o.orderId, day, dayItems, send).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(send ? `Day ${day} diet plan sent. Nurse and Kitchen have been notified.` : `Day ${day} saved as draft.`);
        this.api.chart(o.orderId).subscribe(c => { this.chart.set(c); this.fill(c); });
        this.refresh();
      },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  startRevise() {
    this.error.set(''); this.notice.set('');
    this.revising.set(true);
  }

  cancelRevise() {
    this.error.set(''); this.notice.set('');
    const c = this.chart();
    if (c) this.fill(c);
    this.revising.set(false);
  }

  async saveRevision() {
    this.tried.set(true); this.error.set(''); this.notice.set('');
    const c = this.chart(); const o = this.sel()?.order;
    if (!c || !o) return;
    if (this.errors().length) { this.openSecs.update(x => new Set(x).add('assess')); return; }
    const ok = await this.confirm.ask({
      title: 'Save revision?',
      message: o.frozen
        ? 'The changes apply to every meal that is still editable (its serving time has not started and it is not dispatched yet). Changed meals are marked Revised for the Kitchen, and the Nurse and Kitchen are notified. The chart stays frozen.'
        : 'The chart is updated. The status and the nurse confirmation stay as they are.',
      confirmText: 'Save revision'
    });
    if (!ok) return;
    const json = JSON.stringify({ ...this.f, bmiText: this.bmiText(), ibwText: this.ibwText() });
    this.busy.set(true);
    this.api.revisePlan(o.orderId, this.items(), json).subscribe({
      next: () => {
        this.busy.set(false); this.tried.set(false);
        this.revising.set(false);
        this.notice.set(o.frozen ? 'Revision saved. Nurse and Kitchen have been notified.' : 'Revision saved.');
        this.api.chart(o.orderId).subscribe(ch => { this.chart.set(ch); this.fill(ch); });
        this.refresh();
      },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  async freeze() {
    this.error.set(''); this.notice.set('');
    const o = this.sel()!.order!;
    const ok = await this.confirm.ask(o.mode === 'Npo'
      ? { title: 'Freeze and notify the nurse?', message: 'The NPO instruction will be sent to the nurse.', confirmText: 'Freeze' }
      : { title: 'Freeze and send to kitchen?', message: 'You can still edit each meal until its serving time starts (and before the kitchen dispatches it).', confirmText: 'Freeze' });
    if (!ok) return;
    this.busy.set(true);
    this.api.freeze(o.orderId).subscribe({
      next: () => { this.busy.set(false); this.notice.set(o.mode === 'Npo' ? 'NPO instruction sent to the nurse.' : 'Chart frozen and sent to the kitchen.'); this.refresh(); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  priorityChip(p: LabTestPriority) {
    return p === 'High' ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';
  }
  downloadLabReport(f: LabTestReportFile) {
    this.api.downloadLabReport(f.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = f.fileName;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      },
      error: e => this.error.set(errMsg(e, 'Could not download report file.'))
    });
  }

  private refresh() { this.poll.refreshNow(); this.api.patients().subscribe(p => this.patients.set(p)); }
}
