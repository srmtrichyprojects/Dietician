import { NavService } from '../../core/nav.service';
import { NgTemplateOutlet } from '@angular/common';
import { Component, OnDestroy, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmService } from '../../core/confirm.service';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { download, makePdf } from '../../core/export';
import { CostCategory, FeedingMode, FoodStatus, LabTest, LabTestPriority, LabTestReportFile, Lookups, Patient, PatientType } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { dateTimeOf, groupLabTestsByDay, isoToDisp, localIsoDate } from '../../core/util';
import { FoodStatusComponent } from '../../shared/food-status.component';
import { IconComponent } from '../../shared/icon.component';
import { DoctorLabTableComponent } from './doctor-lab-table.component';

const DIV_LABEL: Record<CostCategory, string> = { Free: 'Free of cost', Payable: 'Payable', Subsidized: 'Subsidized' };
const PATIENT_TYPES: { value: PatientType; label: string }[] = [
  { value: 'Icu', label: 'ICU' }, { value: 'PostSurgery', label: 'Post Surgery' }, { value: 'InPatient', label: 'In-Patient' }
];
const PATIENT_TYPE_LABEL: Record<PatientType, string> = { Icu: 'ICU', PostSurgery: 'Post Surgery', InPatient: 'In-Patient' };
const NPO_REASONS = ['Pre-operative', 'Post-operative', 'GI Bleeding', 'Aspiration Risk', 'Bowel Obstruction', 'Pancreatitis', 'Severe Vomiting', 'Others'];

@Component({
  selector: 'app-patient-detail',
  imports: [FormsModule, NgTemplateOutlet, IconComponent, FoodStatusComponent, DoctorLabTableComponent],
  host: { '(document:click)': 'downloadMenu.set(null)' },
  template: `
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Patient Details</h1>
      <p class="text-sm text-slate-500 mt-0.5">Reviewing nutritional assessment and diet plan</p>
    </div>

    @if (!patient()) {
      <p class="text-sm text-slate-400">{{ loadError() || 'Loading…' }}</p>
    } @else {
    @let p = patient()!;
    <div class="flex flex-col gap-5 max-w-3xl">
      <button type="button" (click)="nav.back('/doctor/patients')" class="flex items-center gap-1.5 text-sm text-emerald-700 hover:text-emerald-800 font-medium mb-1 w-fit">
        <app-icon name="back" size="w-4 h-4" /> Back
      </button>

      <div class="flex items-center gap-2 border-b border-slate-200 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        @for (t of tabDefs; track t.key) {
          <button type="button" (click)="activeTab.set(t.key)"
            class="flex items-center gap-2 px-3 py-3 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors"
            [class]="activeTab() === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
            <app-icon [name]="t.icon" size="w-4 h-4" /> {{ t.label }}
            @if (t.key === 'status' && p.prescribed) { <span class="w-2 h-2 rounded-full bg-emerald-500"></span> }
          </button>
        }
      </div>

      @if (activeTab() === 'plan') {
        <div class="card p-5">
          <div class="mb-4">
            <h3 class="font-bold text-slate-900 text-lg">{{ p.name }}</h3>
            <div class="flex items-center gap-4 mt-1">
              <span class="text-sm text-slate-500">UHID: <span class="font-mono font-medium text-emerald-700">{{ p.uhid }}</span></span>
              <span class="text-sm text-slate-500">IP No: <span class="font-mono font-medium text-slate-700">{{ p.ipNo }}</span></span>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 text-sm">
            <div><span class="text-xs text-slate-400 block">Age</span><span class="text-slate-800 font-medium">{{ p.age }} yrs</span></div>
            <div><span class="text-xs text-slate-400 block">Sex</span><span class="text-slate-800 font-medium">{{ p.sex === 'F' ? 'Female' : 'Male' }}</span></div>
            <div><span class="text-xs text-slate-400 block">Ward</span><span class="text-slate-800 font-medium">{{ p.ward }} · {{ p.department }}</span></div>
            <div><span class="text-xs text-slate-400 block">Bed</span><span class="text-slate-800 font-medium">{{ p.bed }}</span></div>
            <div><span class="text-xs text-slate-400 block">Admitted</span><span class="text-slate-800 font-medium">{{ admitted() }}</span></div>
            <div><span class="text-xs text-slate-400 block">Condition</span><span class="text-slate-800 font-medium">{{ p.condition }}</span></div>
          </div>
        </div>

        @if (!confirmed() && p.order && !editingOrder()) {
          @let ord = p.order;
          <div class="card p-5 flex flex-col gap-4">
            <h4 class="font-semibold text-slate-800">Provisional Diagnosis</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div class="sm:col-span-2">
                <span class="text-xs text-slate-400 block mb-1">Clinical notes</span>
                @if (ord.clinicalNotes) { <p class="text-slate-800 font-medium leading-relaxed">{{ ord.clinicalNotes }}</p> }
                @else { <p class="text-slate-400 italic">No notes entered</p> }
              </div>
              <div>
                <span class="text-xs text-slate-400 block mb-0.5">Food allergy</span>
                @if (ord.foodAllergy) { <span class="text-slate-800 font-medium">{{ ord.foodAllergy }}</span> }
                @else { <span class="text-slate-400 italic">—</span> }
              </div>
              <div>
                <span class="text-xs text-slate-400 block mb-0.5">Drug allergy</span>
                @if (ord.drugAllergy) { <span class="text-slate-800 font-medium">{{ ord.drugAllergy }}</span> }
                @else { <span class="text-slate-400 italic">—</span> }
              </div>
              <div class="sm:col-span-2">
                <span class="text-xs text-slate-400 block mb-1">Diet Prescription</span>
                <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-normal">{{ ord.summary }}</span>
              </div>
              <div>
                <span class="text-xs text-slate-400 block mb-0.5">Patient type</span>
                <span class="text-slate-800 font-medium">{{ typeLabelOf(ord.patientType) }}</span>
              </div>
              <div>
                <span class="text-xs text-slate-400 block mb-0.5">Duration</span>
                <span class="text-slate-800 font-medium">{{ ord.days }} {{ ord.days === 1 ? 'day' : 'days' }}</span>
              </div>
              <div>
                <span class="text-xs text-slate-400 block mb-0.5">Dietitian</span>
                @if (ord.assignedDietitianName) { <span class="text-slate-800 font-medium">{{ ord.assignedDietitianName }}</span> }
                @else { <span class="text-slate-400 italic">—</span> }
              </div>
              <div class="sm:col-span-2">
                <span class="text-xs text-slate-400 block mb-1">Additional remarks</span>
                @if (ord.remarks) { <p class="text-slate-800 font-medium leading-relaxed">{{ ord.remarks }}</p> }
                @else { <span class="text-slate-400 italic">—</span> }
              </div>
            </div>
            <div class="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              @if (ord.chartStarted) {
                <span class="text-xs text-slate-400">Dietitian has started the chart</span>
              }
              <button type="button"
                class="btn-primary disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100"
                [disabled]="ord.chartStarted"
                [title]="ord.chartStarted ? 'Dietitian has started the chart' : ''"
                (click)="startEditOrder(ord)">Edit</button>
            </div>
          </div>
        } @else if (!confirmed()) {
        <div class="card p-5 flex flex-col gap-4">
          <h4 class="font-semibold text-slate-800">Provisional Diagnosis</h4>
          <label class="flex flex-col gap-1.5">
            <span class="text-xs text-slate-500 font-medium">Clinical notes</span>
            <textarea class="input resize-none" rows="3" name="notes" [(ngModel)]="notes" placeholder="Enter observations or instructions…"></textarea>
          </label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-slate-500 font-medium">Food allergy</span>
              <input class="input" type="text" name="foodAllergy" [(ngModel)]="foodAllergy" placeholder="e.g. Peanuts, shellfish (optional)" />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-slate-500 font-medium">Drug allergy</span>
              <input class="input" type="text" name="drugAllergy" [(ngModel)]="drugAllergy" placeholder="e.g. Penicillin, sulfa (optional)" />
            </label>
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-xs text-slate-500 font-medium">Diet Prescription</span>
            @if (p.order && !editingOrder()) {
              <p class="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                Current review: {{ p.order.summary }}. Placing a new review replaces it and restarts the confirmation.</p>
            }
            <div class="grid grid-cols-4 gap-2">
              @for (m of modes; track m.key) {
                <button type="button" (click)="pickMode(m.key)"
                  class="border rounded-xl py-3 flex flex-col items-center gap-1.5 transition-colors"
                  [class]="mode() === m.key ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'">
                  <app-icon [name]="m.icon" /> <span class="text-xs font-medium">{{ m.label }}</span>
                </button>
              }
            </div>

            @switch (mode()) {
              @case ('Oral') {
                <div class="mt-1 fade-in">
                  <p class="text-xs text-slate-500 font-medium mb-2">Select division</p>
                  <div class="grid grid-cols-3 gap-2">
                    @for (d of divisions; track d) {
                      <button type="button" (click)="pickDivision(d)"
                        class="border rounded-xl py-2.5 text-sm font-medium transition-colors"
                        [class]="division() === d ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-700 hover:border-emerald-400'">{{ divLabel[d] }}</button>
                    }
                  </div>
                  @if (division()) {
                    <div class="mt-3 fade-in relative">
                      <input class="input pl-9" type="text" name="diet" autocomplete="off" [placeholder]="'Search ' + divLabel[division()!] + ' diets… e.g. clear liquid'"
                             [ngModel]="dietQuery()" (ngModelChange)="onDietType($event)" />
                      <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300"><app-icon name="search" size="w-4 h-4" /></span>
                      @if (showSugg() && dietQuery().trim()) {
                        <div class="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                          @for (n of suggestions(); track n) {
                            <button type="button" (click)="pickDiet(n)" class="w-full text-left px-3.5 py-2 text-sm text-slate-700 hover:bg-emerald-50 border-b border-slate-100 last:border-0">{{ n }}</button>
                          } @empty { <div class="px-3.5 py-2 text-sm text-slate-400">No matching diet type</div> }
                        </div>
                      }
                    </div>
                    @if (dietName()) {
                      <p class="text-xs text-slate-500 mt-2">Selected: <span class="font-medium text-slate-800">{{ dietName() }}</span>
                        <span class="font-medium text-emerald-700"> ({{ divLabel[division()!] }})</span></p>
                    }
                  }
                </div>
              }
              @case ('Parenteral') {
                <div class="mt-1 fade-in">
                  <p class="text-xs text-slate-500 font-medium mb-2">Select type</p>
                  <div class="grid grid-cols-2 gap-2">
                    @for (s of pnTypes; track s.value) {
                      <button type="button" (click)="subType.set(s.value)" class="border rounded-xl py-2.5 text-xs font-medium transition-colors"
                        [class]="subType() === s.value ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-700 hover:border-emerald-400'">{{ s.label }}</button>
                    }
                  </div>
                </div>
              }
              @case ('Enteral') {
                <div class="mt-1 fade-in">
                  <p class="text-xs text-slate-500 font-medium mb-2">Select type</p>
                  <div class="grid grid-cols-2 gap-2">
                    @for (s of efTypes; track s) {
                      <button type="button" (click)="subType.set(s)" class="border rounded-xl py-2.5 text-xs font-medium transition-colors"
                        [class]="subType() === s ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-700 hover:border-emerald-400'">{{ s }}</button>
                    }
                  </div>
                </div>
              }
              @case ('Npo') {
                <div class="mt-1 fade-in">
                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs text-slate-500 font-medium">Reason for NPO</span>
                    <select class="input" name="npo" [ngModel]="subType() ?? ''" (ngModelChange)="subType.set($event || null)">
                      <option value="">— Select —</option>
                      @for (r of npoReasons; track r) { <option [value]="r">{{ r }}</option> }
                    </select>
                  </label>
                </div>
              }
            }
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-slate-500 font-medium">Patient type *</span>
              <select class="input" name="patientType" [(ngModel)]="patientType" required>
                <option [ngValue]="null">— Select —</option>
                @for (pt of patientTypes; track pt.value) { <option [ngValue]="pt.value">{{ pt.label }}</option> }
              </select>
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-slate-500 font-medium">Duration *</span>
              <div class="relative">
                <input class="input pr-12" type="number" min="1" step="1" name="duration" [(ngModel)]="durationDays" placeholder="1" required />
                <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">days</span>
              </div>
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-slate-500 font-medium">Assign dietitian *</span>
              <select class="input" name="dietitian" [(ngModel)]="dietitianId">
                <option [ngValue]="null">— Select —</option>
                @for (d of lookups()?.dietitians ?? []; track d.id) { <option [ngValue]="d.id">{{ d.name }}</option> }
              </select>
            </label>
          </div>

          <label class="flex flex-col gap-1.5">
            <span class="text-xs text-slate-500 font-medium">Additional remarks</span>
            <textarea class="input resize-none" rows="3" name="remarks" [(ngModel)]="remarks"
              placeholder="Any additional dietary instructions, contraindications, or notes for the dietitian and kitchen…"></textarea>
          </label>

          <div class="flex items-center gap-3 mt-2">
            @if (editingOrder()) {
              <button type="button" class="btn-outline flex-1" (click)="cancelEditOrder()">Cancel</button>
            }
            <button type="button" class="btn-primary flex-1" (click)="preview.set(true)">Preview</button>
          </div>
        </div>
        } @else {
          <div class="card border-emerald-200 p-5 flex flex-col items-center justify-center gap-3 text-center fade-in">
            <div class="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600"><app-icon name="check" size="w-6 h-6" /></div>
            <p class="font-semibold text-slate-900">Doctor Review</p>
            <p class="text-sm text-slate-500">Doctor review placed for {{ p.name }}. Waiting for the dietitian to prescribe the chart.</p>
          </div>
        }
      } @else if (activeTab() === 'investigation') {
        <div class="card p-5 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 class="font-semibold text-slate-800">Add Lab Tests</h3>
              <p class="text-xs text-slate-400 mt-0.5">Optional. Add one or more tests and submit together.</p>
            </div>
            <button type="button" class="btn-outline" (click)="addDraftTest()">Add test</button>
          </div>

          @if (draftTests().length) {
            <div class="flex flex-col gap-2.5">
              @for (r of draftTests(); track r; let i = $index) {
                <div class="grid grid-cols-1 sm:grid-cols-[1.4fr_1.4fr_0.75fr_auto_auto] gap-2 items-center">
                  <input class="input py-1.5" type="text" [(ngModel)]="r.testName" name="lt{{ i }}" placeholder="Test name *" aria-label="Test name" />
                  <input class="input py-1.5" type="text" [(ngModel)]="r.instruction" name="li{{ i }}" placeholder="Instruction (optional)" aria-label="Instruction" />
                  <select class="input py-1.5" [(ngModel)]="r.priority" name="lp{{ i }}" aria-label="Priority">
                    @for (pr of labPriorities; track pr) { <option [value]="pr">{{ pr }}</option> }
                  </select>
                  <div class="flex items-center justify-between sm:justify-start gap-2 px-1">
                    <span class="text-xs font-medium text-slate-600">Mandatory</span>
                    <button type="button" role="switch" [attr.aria-checked]="r.isMandatory" [attr.aria-label]="'Mandatory test ' + (i + 1)"
                      (click)="r.isMandatory = !r.isMandatory"
                      class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      [class]="r.isMandatory ? 'bg-emerald-600' : 'bg-slate-200'">
                      <span class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                        [class]="r.isMandatory ? 'translate-x-6' : 'translate-x-1'"></span>
                    </button>
                  </div>
                  <button type="button" class="text-slate-400 hover:text-red-600 p-1.5 justify-self-end" aria-label="Remove test" (click)="removeDraftTest(i)"><app-icon name="x" size="w-4 h-4" /></button>
                </div>
              }
            </div>
            @if (labError()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ labError() }}</p> }
            <div class="flex justify-end">
              <button type="button" class="btn-primary" [disabled]="labSaving()" (click)="submitLabTests()">{{ labSaving() ? 'Submitting…' : 'Submit tests' }}</button>
            </div>
          }
        </div>

        <div class="card overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 class="font-semibold text-slate-800">Investigation</h3>
            <span class="text-xs text-slate-400">{{ todayLabTests().length }} test{{ todayLabTests().length === 1 ? '' : 's' }}</span>
          </div>
          <app-doctor-lab-table [tests]="todayLabTests()" emptyText="No tests ordered today." (download)="downloadLabReport($event)" />
        </div>
        <p class="text-xs text-slate-500"><span class="text-red-600">*</span> Mandatory test</p>
      } @else if (activeTab() === 'reports') {
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div class="flex items-center gap-3">
            <h3 class="font-semibold text-slate-800">Lab Reports</h3>
            <span class="text-xs text-slate-400">{{ labTests().length }} test{{ labTests().length === 1 ? '' : 's' }}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" (click)="openAllLabReports()"
              class="inline-flex items-center justify-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 transition-colors">
              View all
            </button>
            <div class="relative" (click)="$event.stopPropagation()">
              <button type="button" (click)="toggleDownloadMenu('header')" class="btn-primary py-2 px-4">
                <app-icon name="download" size="w-4 h-4" /> Download
              </button>
              @if (downloadMenu() === 'header') {
                <div class="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30 fade-in">
                  <ng-container *ngTemplateOutlet="downloadOptions" />
                </div>
              }
            </div>
          </div>
        </div>
        @if (labError()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ labError() }}</p> }
        @if (!labReportGroups().length) {
          <div class="card p-10 text-center text-sm text-slate-400">No lab tests ordered for this patient.</div>
        } @else {
          @for (g of labReportGroups(); track g.dateIso) {
            <div class="flex flex-col gap-2">
              <h4 class="text-sm font-semibold text-slate-700">{{ g.dateLabel }}</h4>
              <div class="card overflow-hidden">
                <app-doctor-lab-table [tests]="g.tests" emptyText="No lab tests ordered for this patient." (download)="downloadLabReport($event)" />
              </div>
            </div>
          }
          <p class="text-xs text-slate-500"><span class="text-red-600">*</span> Mandatory test</p>
        }
      } @else {
        <app-food-status [order]="p.order" [patientId]="p.id" />
      }
    </div>

    <!-- All Lab Reports modal -->
    @if (showAllReports()) {
      <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-0 sm:p-4" (click)="closeAllLabReports()">
        <div class="bg-white w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden fade-in" (click)="$event.stopPropagation()">
          <div class="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
            <div>
              <h3 class="text-lg font-bold text-slate-900">All Lab Reports</h3>
              <p class="text-xs sm:text-sm text-slate-500 mt-0.5">{{ p.name }} · <span class="font-mono text-emerald-700">{{ p.uhid }}</span></p>
            </div>
            <button type="button" (click)="closeAllLabReports()" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600" aria-label="Close"><app-icon name="x" /></button>
          </div>
          <div class="flex-1 overflow-y-auto p-4 sm:p-6" style="min-height:0">
            @if (labError()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2 mb-3">{{ labError() }}</p> }
            <div class="border border-slate-200 rounded-xl overflow-hidden">
              <app-doctor-lab-table [tests]="allLabTestsDesc()" emptyText="No lab tests ordered for this patient." (download)="downloadLabReport($event)" />
            </div>
            @if (allLabTestsDesc().length) {
              <p class="text-xs text-slate-500 mt-2"><span class="text-red-600">*</span> Mandatory test</p>
            }
          </div>
          <div class="shrink-0 border-t border-slate-200 bg-white px-5 sm:px-6 py-4 flex items-center justify-end gap-3">
            <div class="relative" (click)="$event.stopPropagation()">
              <button type="button" (click)="toggleDownloadMenu('modal')" class="btn-primary">
                <app-icon name="download" size="w-4 h-4" /> Download
              </button>
              @if (downloadMenu() === 'modal') {
                <div class="absolute right-0 bottom-full mb-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30 fade-in">
                  <ng-container *ngTemplateOutlet="downloadOptions" />
                </div>
              }
            </div>
            <button type="button" class="btn-outline" (click)="closeAllLabReports()">Close</button>
          </div>
        </div>
      </div>
    }

    <ng-template #downloadOptions>
      <button type="button" (click)="downloadSummaryPdf()"
        class="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition-colors">
        Summary PDF
      </button>
      <button type="button" [disabled]="!hasUploadedFiles() || zipDownloading()" (click)="downloadAllLabZip()"
        class="w-full text-left px-4 py-2.5 text-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        [class]="hasUploadedFiles() ? 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-800' : 'text-slate-400'">
        <span class="block">{{ zipDownloading() ? 'Preparing ZIP…' : 'All report files (ZIP)' }}</span>
        @if (!hasUploadedFiles()) {
          <span class="block text-xs text-slate-400 mt-0.5">No uploaded files to download</span>
        }
      </button>
    </ng-template>

    <!-- review preview -->
    @if (preview()) {
      <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-2 sm:p-4">
        <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-[94%] sm:w-[92%] max-w-[720px] max-h-[90vh] flex flex-col overflow-hidden fade-in">
          <div class="h-12 px-5 flex items-center justify-end shrink-0">
            <button type="button" (click)="preview.set(false)" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600" aria-label="Close"><app-icon name="x" /></button>
          </div>
          <div class="flex-1 overflow-y-auto px-6 pb-6 pt-1 flex flex-col gap-5" style="min-height:0">
            <section class="bg-slate-50 border border-slate-200 rounded-xl p-5">
              <h4 class="text-[15px] font-semibold text-slate-900 pb-2 mb-3 border-b border-emerald-200 flex items-center gap-2">
                <span class="w-1 h-4 rounded-full bg-emerald-600"></span>Patient Details
              </h4>
              <div class="mb-4">
                <h3 class="font-bold text-slate-900 text-lg">{{ p.name }}</h3>
                <div class="flex items-center gap-4 mt-1 flex-wrap">
                  <span class="text-sm text-slate-500">UHID: <span class="font-mono font-medium text-emerald-700">{{ p.uhid }}</span></span>
                  <span class="text-sm text-slate-500">IP No: <span class="font-mono font-medium text-slate-700">{{ p.ipNo }}</span></span>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span class="text-xs text-slate-400 block">Age</span><span class="text-slate-800 font-medium">{{ p.age }} yrs</span></div>
                <div><span class="text-xs text-slate-400 block">Sex</span><span class="text-slate-800 font-medium">{{ p.sex === 'F' ? 'Female' : 'Male' }}</span></div>
                <div><span class="text-xs text-slate-400 block">Ward</span><span class="text-slate-800 font-medium">{{ p.ward }} · {{ p.department }}</span></div>
                <div><span class="text-xs text-slate-400 block">Bed</span><span class="text-slate-800 font-medium">{{ p.bed }}</span></div>
                <div><span class="text-xs text-slate-400 block">Admitted</span><span class="text-slate-800 font-medium">{{ admitted() }}</span></div>
                <div><span class="text-xs text-slate-400 block">Condition</span><span class="text-slate-800 font-medium">{{ p.condition }}</span></div>
              </div>
            </section>

            <section class="pt-5 border-t border-slate-200">
              <h4 class="text-[15px] font-semibold text-slate-900 pb-2 mb-3 border-b border-emerald-200 flex items-center gap-2">
                <span class="w-1 h-4 rounded-full bg-emerald-600"></span>Provisional Diagnosis
              </h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div class="sm:col-span-2">
                  <span class="text-xs text-slate-400 block mb-1">Clinical notes</span>
                  @if (notes) { <p class="text-slate-800 font-medium leading-relaxed">{{ notes }}</p> }
                  @else { <p class="text-slate-400 italic">No notes entered</p> }
                </div>
                <div>
                  <span class="text-xs text-slate-400 block mb-0.5">Food allergy</span>
                  @if (foodAllergy.trim()) { <span class="text-slate-800 font-medium">{{ foodAllergy.trim() }}</span> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
                <div>
                  <span class="text-xs text-slate-400 block mb-0.5">Drug allergy</span>
                  @if (drugAllergy.trim()) { <span class="text-slate-800 font-medium">{{ drugAllergy.trim() }}</span> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
                <div class="sm:col-span-2">
                  <span class="text-xs text-slate-400 block mb-1">Diet Prescription</span>
                  @if (mode()) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-normal">{{ summary() }}</span> }
                  @else { <span class="text-slate-400 italic">{{ summary() }}</span> }
                </div>
                <div>
                  <span class="text-xs text-slate-400 block mb-0.5">Patient type</span>
                  @if (patientType) { <span class="text-slate-800 font-medium">{{ patientTypeLabel() }}</span> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
                <div>
                  <span class="text-xs text-slate-400 block mb-0.5">Duration</span>
                  @if (validDays()) { <span class="text-slate-800 font-medium">{{ validDays() }} {{ validDays() === 1 ? 'day' : 'days' }}</span> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
                <div>
                  <span class="text-xs text-slate-400 block mb-0.5">Dietitian</span>
                  @if (dietitianName() !== '—') { <span class="text-slate-800 font-medium">{{ dietitianName() }}</span> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
                <div class="sm:col-span-2">
                  <span class="text-xs text-slate-400 block mb-1">Additional remarks</span>
                  @if (remarks) { <p class="text-slate-800 font-medium leading-relaxed">{{ remarks }}</p> }
                  @else { <span class="text-slate-400 italic">—</span> }
                </div>
              </div>
            </section>

            @if (!complete()) {
              <div class="flex items-start gap-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3.5 py-2.5 text-[13px] leading-snug">
                <svg class="w-4 h-4 shrink-0 mt-0.5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86l-8.02 14A1 1 0 003.14 19h17.72a1 1 0 00.87-1.5l-8.02-14a1 1 0 00-1.72 0z" />
                </svg>
                <span>Complete Patient type, Diet Prescription (feeding mode and its options), Duration (whole number >= 1 day), and assign a dietitian to place the review.</span>
              </div>
            }
            @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
          </div>
          <div class="shrink-0 border-t border-slate-200 bg-white px-6 py-4 flex items-center justify-end gap-3">
            <button type="button" class="btn-outline" (click)="preview.set(false)">Edit</button>
            <button type="button" class="btn-primary border border-transparent" [disabled]="!complete() || placing()" (click)="place()">{{ placing() ? 'Placing…' : 'Submit' }}</button>
          </div>
        </div>
      </div>
    }
    }
  </div>`
})
export class PatientDetailComponent implements OnDestroy {
  nav = inject(NavService);
  private confirm = inject(ConfirmService);
  private api = inject(ApiService);
  private poll = inject(PollService);

  // route inputs (withComponentInputBinding): /doctor/patients/:id?tab=status
  id = input.required<string>();
  tab = input<string | undefined>();

  tabDefs: { key: 'plan' | 'investigation' | 'reports' | 'status'; label: string; icon: string }[] = [
    { key: 'plan', label: 'Diet Planning', icon: 'plan' },
    { key: 'investigation', label: 'Investigation', icon: 'lab' },
    { key: 'reports', label: 'Lab Reports', icon: 'history' },
    { key: 'status', label: 'Food status', icon: 'status' }
  ];
  labPriorities: LabTestPriority[] = ['Low', 'High'];
  modes: { key: FeedingMode; label: string; icon: string }[] = [
    { key: 'Oral', label: 'Oral Diet', icon: 'oral' }, { key: 'Parenteral', label: 'Parenteral Nutrition', icon: 'pn' },
    { key: 'Enteral', label: 'Enteral Feeding', icon: 'ef' }, { key: 'Npo', label: 'NPO', icon: 'npo' }];
  divisions: CostCategory[] = ['Free', 'Payable', 'Subsidized'];
  divLabel = DIV_LABEL;
  pnTypes = [{ value: 'PPN (Peripheral Parenteral Nutrition)', label: 'PPN (Peripheral)' }, { value: 'TPN (Total Parenteral Nutrition)', label: 'TPN (Total)' }];
  efTypes = ['Kitchen Feed', 'Supplement'];
  npoReasons = NPO_REASONS;
  patientTypes = PATIENT_TYPES;

  patient = signal<Patient | null>(null);
  lookups = signal<Lookups | null>(null);
  loadError = signal('');
  activeTab = signal<'plan' | 'investigation' | 'reports' | 'status'>('plan');

  labTests = signal<LabTest[]>([]);
  draftTests = signal<{ testName: string; instruction: string; priority: LabTestPriority; isMandatory: boolean; sortOrder: number }[]>([]);
  labSaving = signal(false);
  labError = signal('');
  showAllReports = signal(false);
  downloadMenu = signal<'header' | 'modal' | null>(null);
  zipDownloading = signal(false);
  hasUploadedFiles = computed(() => this.labTests().some(t => t.reportFiles.length > 0));
  allLabTestsDesc = computed(() => [...this.labTests()].sort((a, b) => b.orderNo - a.orderNo || b.id - a.id));
  todayLabTests = computed(() => {
    const todayIso = localIsoDate(new Date());
    return [...this.labTests()]
      .filter(t => localIsoDate(t.requestedAtUtc) === todayIso)
      .sort((a, b) => a.orderNo - b.orderNo || a.id - b.id);
  });
  labReportGroups = computed(() => groupLabTestsByDay(this.labTests()));

  // prescription form
  mode = signal<FeedingMode | null>(null);
  division = signal<CostCategory | null>(null);
  dietQuery = signal('');
  dietName = signal<string | null>(null);
  showSugg = signal(false);
  subType = signal<string | null>(null);
  patientType: PatientType | null = null;
  notes = '';
  foodAllergy = '';
  drugAllergy = '';
  durationDays: number | null = null;
  remarks = '';
  dietitianId: number | null = null;

  preview = signal(false);
  placing = signal(false);
  confirmed = signal(false);
  editingOrder = signal(false);
  error = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  admitted = computed(() => { const p = this.patient(); return p ? isoToDisp(p.admittedOn) : ''; });
  suggestions = computed(() => {
    const d = this.division(), q = this.dietQuery().trim().toLowerCase();
    return d && q ? (this.lookups()?.diets[d] ?? []).filter(n => n.toLowerCase().includes(q)) : [];
  });
  validDays = () => {
    const n = Number(this.durationDays);
    return Number.isInteger(n) && n >= 1 ? n : null;
  };
  patientTypeLabel = () => this.patientType ? PATIENT_TYPE_LABEL[this.patientType] : '—';
  typeLabelOf = (pt: PatientType) => PATIENT_TYPE_LABEL[pt] ?? pt;
  complete = () => {
    const m = this.mode();
    if (!this.patientType || !this.validDays() || !this.dietitianId) return false;          // patient type, whole-number days >= 1, and assigned dietitian are required
    if (m === 'Oral') return !!(this.division() && this.dietName());
    return !!m && !!this.subType();
  };
  summary = computed(() => {
    const m = this.mode(), d = this.division();
    if (m === 'Oral') return `Oral Diet${d ? ' → ' + DIV_LABEL[d] : ' (division not chosen)'}${this.dietName() ? ' → ' + this.dietName() : (d ? ' (diet not chosen)' : '')}`;
    if (m === 'Parenteral') return `Parenteral Nutrition${this.subType() ? ' → ' + this.subType() : ' (type not chosen)'}`;
    if (m === 'Enteral') return `Enteral Feeding${this.subType() ? ' → ' + this.subType() : ' (type not chosen)'}`;
    if (m === 'Npo') return `NPO${this.subType() ? ' — Reason: ' + this.subType() : ' (reason not chosen)'}`;
    return 'Not yet selected';
  });
  dietitianName = () => this.lookups()?.dietitians.find(d => d.id === this.dietitianId)?.name ?? '—';

  constructor() {
    this.api.lookups().subscribe(l => this.lookups.set(l));
    // open the right tab and (re)load whenever the route changes
    effect(() => {
      const t = this.tab();
      this.activeTab.set(
        t === 'status' ? 'status'
        : t === 'reports' ? 'reports'
        : (t === 'investigation' || t === 'labs') ? 'investigation'
        : 'plan'
      );
    });
    effect(() => { this.id(); untracked(() => { this.resetForm(); this.patient.set(null); this.load(); }); });
    // keep the Food Status live: reload on every poll
    effect(() => { this.poll.tick(); untracked(() => { if (this.patient()) this.load(); }); });
  }

  ngOnDestroy() { clearTimeout(this.timer); }

  private load() {
    const pid = Number(this.id());
    this.api.patient(pid).subscribe({
      next: p => this.patient.set(p),
      error: e => this.loadError.set(errMsg(e, 'Patient not found.'))
    });
    this.api.labTests(pid).subscribe({ next: t => this.labTests.set(t), error: () => {} });
  }

  private resetForm() {
    this.mode.set(null); this.division.set(null); this.dietQuery.set(''); this.dietName.set(null); this.subType.set(null);
    this.showSugg.set(false); this.patientType = null; this.notes = ''; this.foodAllergy = ''; this.drugAllergy = ''; this.durationDays = null; this.remarks = ''; this.dietitianId = null;
    this.preview.set(false); this.confirmed.set(false); this.editingOrder.set(false); this.error.set('');
    this.draftTests.set([]); this.labError.set(''); this.labTests.set([]);
    this.showAllReports.set(false); this.downloadMenu.set(null); this.zipDownloading.set(false);
  }

  startEditOrder(o: FoodStatus) {
    this.patientType = o.patientType;
    this.notes = o.clinicalNotes || '';
    this.foodAllergy = o.foodAllergy || '';
    this.drugAllergy = o.drugAllergy || '';
    this.durationDays = o.days;
    this.dietitianId = o.assignedDietitianId;
    this.remarks = o.remarks || '';
    this.mode.set(o.mode);
    this.division.set(o.mode === 'Oral' ? o.division : null);
    this.dietName.set(o.mode === 'Oral' ? o.dietName : null);
    this.dietQuery.set(o.mode === 'Oral' ? (o.dietName ?? '') : '');
    this.subType.set(o.mode === 'Oral' ? null : o.subType);
    this.showSugg.set(false);
    this.error.set('');
    this.editingOrder.set(true);
  }

  cancelEditOrder() {
    this.editingOrder.set(false);
    this.preview.set(false);
    this.error.set('');
  }

  addDraftTest() {
    this.labError.set('');
    this.draftTests.update(rows => [...rows, { testName: '', instruction: '', priority: 'Low', isMandatory: false, sortOrder: rows.length + 1 }]);
  }
  removeDraftTest(i: number) { this.draftTests.update(rows => rows.filter((_, idx) => idx !== i)); }
  async submitLabTests() {
    const p = this.patient(); if (!p) return;
    const rows = this.draftTests(); if (rows.length === 0) return;
    if (rows.some(r => !r.testName.trim())) { this.labError.set('Every test row requires a test name.'); return; }
    if (!(await this.confirm.ask({
      title: 'Submit lab tests?',
      message: 'Submitted tests cannot be edited or deleted once saved.',
      confirmText: 'Submit tests'
    }))) return;
    this.labSaving.set(true); this.labError.set('');
    this.api.createLabTests(p.id, rows.map((r, i) => ({
      testName: r.testName.trim(),
      instruction: r.instruction.trim() || null,
      priority: r.priority,
      isMandatory: r.isMandatory,
      sortOrder: i + 1
    }))).subscribe({
      next: list => { this.labSaving.set(false); this.draftTests.set([]); this.labTests.set(list); },
      error: e => { this.labSaving.set(false); this.labError.set(errMsg(e)); }
    });
  }
  downloadLabReport(f: LabTestReportFile) {
    this.api.downloadLabReport(f.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = f.fileName;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      },
      error: e => this.labError.set(errMsg(e, 'Could not download report file.'))
    });
  }

  openAllLabReports() { this.downloadMenu.set(null); this.showAllReports.set(true); }
  closeAllLabReports() { this.downloadMenu.set(null); this.showAllReports.set(false); }
  toggleDownloadMenu(where: 'header' | 'modal') { this.downloadMenu.update(cur => cur === where ? null : where); }

  downloadSummaryPdf() {
    const p = this.patient(); if (!p) return;
    this.downloadMenu.set(null);
    const todayIso = localIsoDate(new Date());
    const dateCompact = todayIso.replace(/-/g, '');
    const generated = `${isoToDisp(todayIso)} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    const tests = this.allLabTestsDesc();
    const rows = tests.length
      ? tests.map(t => [
          String(t.orderNo),
          dateTimeOf(t.requestedAtUtc),
          `${t.testName}${t.isMandatory ? ' *' : ''}`,
          t.reportFiles.length ? t.reportFiles.map(f => f.fileName).join('\n') : 'Awaiting upload',
          t.reportFiles.length ? t.reportFiles.map(f => dateTimeOf(f.uploadedAtUtc)).join('\n') : '-'
        ])
      : [['-', '-', 'No lab tests ordered for this patient.', '-', '-']];
    const bytes = makePdf(
      'Lab Reports',
      `Patient: ${p.name} | UHID: ${p.uhid} | IP No: ${p.ipNo} | Generated: ${generated}`,
      ['Order No', 'Ordered at', 'Test name', 'Uploaded document', 'Uploaded at'],
      rows,
      [70, 120, 210, 210, 120]
    );
    download(`LabReports_${p.uhid}_${dateCompact}.pdf`, new Uint8Array(bytes), 'application/pdf');
  }

  downloadAllLabZip() {
    const p = this.patient(); if (!p || !this.hasUploadedFiles() || this.zipDownloading()) return;
    this.downloadMenu.set(null);
    this.zipDownloading.set(true); this.labError.set('');
    const dateCompact = localIsoDate(new Date()).replace(/-/g, '');
    this.api.downloadLabReportsZip(p.id).subscribe({
      next: blob => {
        this.zipDownloading.set(false);
        download(`LabFiles_${p.uhid}_${dateCompact}.zip`, blob, 'application/zip');
      },
      error: e => {
        this.zipDownloading.set(false);
        this.labError.set(errMsg(e, 'Could not download lab report files.'));
      }
    });
  }

  pickMode(m: FeedingMode) {
    this.mode.set(m); this.division.set(null); this.dietQuery.set(''); this.dietName.set(null); this.subType.set(null);
  }
  pickDivision(d: CostCategory) { this.division.set(d); this.dietName.set(null); this.dietQuery.set(''); this.showSugg.set(false); }
  onDietType(v: string) { this.dietQuery.set(v); this.dietName.set(null); this.showSugg.set(true); }
  pickDiet(n: string) { this.dietName.set(n); this.dietQuery.set(n); this.showSugg.set(false); }

  async place() {
    const p = this.patient(); const m = this.mode(); const days = this.validDays();
    if (!p || !m || !this.patientType || !days || !this.complete()) return;
    const isEdit = this.editingOrder() && !!p.order;
    if (!(await this.confirm.ask({
      title: isEdit ? 'Save doctor review?' : 'Place doctor review?',
      message: `${p.name} · ${this.summary()}`,
      confirmText: isEdit ? 'Save review' : 'Place review'
    }))) return;
    this.placing.set(true); this.error.set('');
    const body = {
      patientId: p.id, patientType: this.patientType, clinicalNotes: this.notes,
      foodAllergy: this.foodAllergy.trim(), drugAllergy: this.drugAllergy.trim(),
      mode: m,
      division: m === 'Oral' ? this.division() : null, dietName: m === 'Oral' ? this.dietName() : null,
      subType: m === 'Oral' ? null : this.subType(),
      days, assignedDietitianId: this.dietitianId, remarks: this.remarks
    };
    const req = isEdit ? this.api.updateOrder(p.order!.orderId, body) : this.api.placeOrder(body);
    req.subscribe({
      next: () => {
        this.placing.set(false); this.preview.set(false); this.editingOrder.set(false); this.confirmed.set(true); this.load();
        this.timer = setTimeout(() => { this.resetForm(); this.load(); }, 3500);
      },
      error: e => { this.placing.set(false); this.error.set(errMsg(e)); }
    });
  }
}
