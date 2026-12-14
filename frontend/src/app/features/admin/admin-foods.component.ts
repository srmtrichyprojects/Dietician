import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { AdminFood, CostCategory, FoodSubItem, SaveAdminFoodRequest } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { IconComponent } from '../../shared/icon.component';

const UNITS = ['pcs', 'g', 'ml'];
const COST_OPTIONS: { key: CostCategory; label: string; chipCls: string }[] = [
  { key: 'Free', label: 'Free of cost', chipCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { key: 'Payable', label: 'Payable', chipCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { key: 'Subsidized', label: 'Subsidized', chipCls: 'bg-amber-50 text-amber-700 border-amber-200' }
];

type FoodTab = 'single' | 'combo';

interface DraftSubItem {
  itemName: string;
  quantity: number | null;
  unit: string;
  nameTouched?: boolean;
  qtyTouched?: boolean;
}

@Component({
  selector: 'app-admin-foods',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Foods</h1>
        <p class="text-sm text-slate-500 mt-0.5">Manage single foods, combos, diet type suitability and pricing</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <div class="relative w-64">
          <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
            <app-icon name="search" size="w-4 h-4" />
          </span>
          <input type="text" class="input pl-10 w-full" placeholder="Search Food ID, name or item"
            [ngModel]="search()" (ngModelChange)="onSearch($event)" />
        </div>
        <select class="input w-44" [ngModel]="filterDiet()" (ngModelChange)="filterDiet.set($event); onFilter()">
          <option value="">All diet types</option>
          @for (d of dietTypes(); track d) { <option [value]="d">{{ d }}</option> }
        </select>
        <select class="input w-44" [ngModel]="filterCost()" (ngModelChange)="filterCost.set($event); onFilter()">
          <option value="">All cost categories</option>
          @for (c of costOptions; track c.key) { <option [value]="c.key">{{ c.label }}</option> }
        </select>
        <select class="input w-36" [ngModel]="filterStatus()" (ngModelChange)="filterStatus.set($event); onFilter()">
          <option value="">All status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        @if (search() || filterDiet() || filterCost() || filterStatus()) {
          <button type="button" class="btn-outline" (click)="clearFilters()">Clear</button>
        }
        <button type="button" class="btn-primary" (click)="openAdd()">Add food</button>
      </div>
    </div>

    @if (successNotice()) {
      <div class="flex items-center justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
        <span>{{ successNotice() }}</span>
        <button type="button" (click)="successNotice.set('')" class="text-emerald-600 hover:text-emerald-900" aria-label="Dismiss">
          <app-icon name="x" size="w-4 h-4" />
        </button>
      </div>
    }

    @if (loadError()) {
      <p class="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{{ loadError() }}</p>
    }

    <div class="card overflow-hidden">
      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">Food ID</th><th class="th">Food name</th><th class="th">Items</th>
            <th class="th">Calories (kcal)</th><th class="th">Diet types</th>
            <th class="th">Cost category</th><th class="th">Price (₹)</th>
            <th class="th">Status</th><th class="th">Actions</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (f of items(); track f.id) {
              <tr class="hover:bg-slate-50 transition-colors align-top">
                <td class="px-4 py-3.5 text-xs font-mono font-semibold text-emerald-700 whitespace-nowrap">{{ f.code }}</td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ f.name }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 min-w-[200px]">{{ f.itemsSummary || '—' }}</td>
                <td class="px-4 py-3.5 text-sm font-medium text-slate-800 whitespace-nowrap">{{ f.caloriesPerUnit }}</td>
                <td class="px-4 py-3.5">
                  <div class="flex flex-wrap gap-1 min-w-[160px]">
                    @for (d of f.dietTypes; track d) {
                      <span class="chip bg-slate-100 text-slate-700 border-slate-200">{{ d }}</span>
                    }
                  </div>
                </td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <span class="chip" [class]="costChip(f.costCategory)">{{ costLabel(f.costCategory) }}</span>
                </td>
                <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">₹{{ f.price }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <span class="chip" [class]="f.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'">
                    {{ f.isActive ? 'Active' : 'Inactive' }}
                  </span>
                </td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <button type="button" class="btn-outline py-1.5 px-3 text-xs" (click)="openEdit(f)">Edit</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="9" class="px-5 py-12 text-center text-sm text-slate-400">{{ loaded() ? 'No foods found' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>

      @if (total() > 0) {
        <div class="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-4 flex-wrap text-xs text-slate-500">
          <span>Showing {{ rangeStart() }}–{{ rangeEnd() }} of {{ total() }} foods</span>
          <div class="flex items-center gap-2">
            <button type="button" class="btn-outline py-1.5 px-3 text-xs" [disabled]="page() <= 1" (click)="go(page() - 1)">Previous</button>
            <span class="font-medium text-slate-700">Page {{ page() }} of {{ totalPages() }}</span>
            <button type="button" class="btn-outline py-1.5 px-3 text-xs" [disabled]="page() >= totalPages()" (click)="go(page() + 1)">Next</button>
          </div>
        </div>
      }
    </div>
  </div>

  @if (modalOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl flex flex-col overflow-hidden fade-in max-h-[90vh]">
        <div class="px-6 pt-5 pb-3 flex items-center justify-between shrink-0">
          <h3 class="text-lg font-bold text-slate-900">{{ editingId() ? 'Edit Food' : 'Add Food' }}</h3>
          <button type="button" (click)="closeModal()" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>

        <div class="px-6 flex items-center gap-1 border-b border-slate-200 shrink-0">
          @if (!editingId() || activeTab() === 'single') {
            <button type="button" (click)="!editingId() && activeTab.set('single')"
              class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap"
              [class]="activeTab() === 'single' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
              <span>Single food</span>
              @if (singleTabHasError()) {
                <span class="w-2 h-2 rounded-full bg-red-500"></span>
              }
            </button>
          }
          @if (!editingId() || activeTab() === 'combo') {
            <button type="button" (click)="!editingId() && activeTab.set('combo')"
              class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap"
              [class]="activeTab() === 'combo' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
              <span>Combo</span>
              @if (comboTabHasError()) {
                <span class="w-2 h-2 rounded-full bg-red-500"></span>
              }
            </button>
          }
        </div>

        <div class="px-6 py-4 flex-1 min-h-0 overflow-y-auto flex flex-col gap-4">
        @if (activeTab() === 'single') {
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Food ID</span>
              <input type="text" class="input bg-slate-100 font-mono" [value]="singleCode()" disabled />
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Food Name *</span>
              <input type="text" class="input" [ngModel]="singleName()" (ngModelChange)="singleName.set($event)"
                (blur)="sTouchedName.set(true)" placeholder="e.g. Boiled Egg" />
              @if ((sTouchedName() || (saveAttempted() && shouldValidateSingle())) && !singleName().trim()) {
                <span class="text-[11px] text-red-600">Food name is required.</span>
              }
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Quantity *</span>
              <input type="number" min="1" step="any" class="input" [ngModel]="singleQty()" (ngModelChange)="singleQty.set($event)"
                (blur)="sTouchedQty.set(true)" placeholder="e.g. 150" />
              @if ((sTouchedQty() || (saveAttempted() && shouldValidateSingle())) && isPosNumInvalid(singleQty())) {
                <span class="text-[11px] text-red-600">Quantity must be greater than 0.</span>
              }
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Unit *</span>
              <select class="input" [ngModel]="singleUnit()" (ngModelChange)="singleUnit.set($event)">
                @for (u of units; track u) { <option [value]="u">{{ u }}</option> }
              </select>
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Calories *</span>
              <div class="relative">
                <input type="number" min="1" step="1" class="input pr-12" [ngModel]="singleCalories()" (ngModelChange)="singleCalories.set($event)"
                  (blur)="sTouchedCal.set(true)" placeholder="e.g. 120" />
                <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">kcal</span>
              </div>
              @if ((sTouchedCal() || (saveAttempted() && shouldValidateSingle())) && isCalInvalid(singleCalories())) {
                <span class="text-[11px] text-red-600">Calories must be 0 or greater.</span>
              }
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Cost Category *</span>
              <div class="flex flex-wrap gap-2">
                @for (c of costOptions; track c.key) {
                  <button type="button" (click)="setSingleCost(c.key)"
                    class="px-3 py-2 rounded-xl border text-xs font-semibold transition-colors"
                    [class]="singleCost() === c.key ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'">
                    {{ c.label }}
                  </button>
                }
              </div>
            </div>

            @if (singleCost() !== 'Free') {
              <label class="flex flex-col gap-1">
                <span class="text-xs font-semibold text-slate-500">Price (₹) *</span>
                <input type="number" min="1" step="any" class="input" [ngModel]="singlePrice()" (ngModelChange)="singlePrice.set($event)"
                  (blur)="sTouchedPrice.set(true)" placeholder="e.g. 20" />
                @if ((sTouchedPrice() || (saveAttempted() && shouldValidateSingle())) && isPosNumInvalid(singlePrice())) {
                  <span class="text-[11px] text-red-600">Price must be greater than 0.</span>
                }
              </label>
            }
          </div>

          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-slate-500">Suitable Diet Types (select at least 1) *</span>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              @for (d of dietTypes(); track d) {
                <label class="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors"
                  [class]="singleDiets().includes(d) ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold' : 'border-slate-200 text-slate-700 hover:bg-slate-50'">
                  <input type="checkbox" class="accent-emerald-600" [checked]="singleDiets().includes(d)" (change)="toggleSingleDiet(d)" />
                  <span class="truncate">{{ d }}</span>
                </label>
              }
            </div>
            @if (saveAttempted() && singleDiets().length === 0 && shouldValidateSingle()) {
              <span class="text-[11px] text-red-600">Select at least one suitable diet type.</span>
            }
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-slate-100">
            <span class="text-xs font-semibold text-slate-500">Status</span>
            <button type="button" (click)="singleActive.set(!singleActive())"
              class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
              [class]="singleActive() ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'">
              <span class="w-2.5 h-2.5 rounded-full" [class]="singleActive() ? 'bg-emerald-600' : 'bg-slate-400'"></span>
              <span>{{ singleActive() ? 'Active' : 'Inactive' }}</span>
            </button>
          </div>
        } @else {
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Food ID</span>
              <input type="text" class="input bg-slate-100 font-mono" [value]="comboCode()" disabled />
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Food Name *</span>
              <input type="text" class="input" [ngModel]="comboName()" (ngModelChange)="onComboNameInput($event)"
                (blur)="cTouchedName.set(true)" placeholder="Auto-generated from items" />
              @if ((cTouchedName() || (saveAttempted() && shouldValidateCombo())) && !comboName().trim()) {
                <span class="text-[11px] text-red-600">Food name is required.</span>
              }
            </label>
          </div>

          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-slate-500">Items (minimum 2) *</span>
              <button type="button" class="btn-outline py-1 px-3 text-xs" (click)="addComboItemRow()">Add item</button>
            </div>
            <div class="flex flex-col gap-2">
              @for (it of comboItems(); track $index; let i = $index) {
                <div class="flex flex-col gap-1">
                  <div class="grid gap-2 items-center" style="grid-template-columns: 1.8fr .8fr .8fr auto">
                    <input type="text" class="input py-1.5" [ngModel]="it.itemName"
                      (ngModelChange)="onComboItemNameChange(i, $event)" (blur)="markComboItemTouched(i, 'name')" placeholder="Item name *" />
                    <input type="number" min="1" step="any" class="input py-1.5" [ngModel]="it.quantity"
                      (ngModelChange)="onComboItemQtyChange(i, $event)" (blur)="markComboItemTouched(i, 'qty')" placeholder="Qty" />
                    <select class="input py-1.5" [(ngModel)]="it.unit">
                      @for (u of units; track u) { <option [value]="u">{{ u }}</option> }
                    </select>
                    <button type="button" class="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                      [disabled]="comboItems().length <= 2" aria-label="Remove item" (click)="removeComboItemRow(i)">
                      <app-icon name="x" size="w-4 h-4" />
                    </button>
                  </div>
                  @if ((it.nameTouched || (saveAttempted() && shouldValidateCombo())) && !it.itemName.trim()) {
                    <span class="text-[11px] text-red-600">Item name is required.</span>
                  }
                  @if ((it.qtyTouched || (saveAttempted() && shouldValidateCombo())) && isPosNumInvalid(it.quantity)) {
                    <span class="text-[11px] text-red-600">Quantity must be greater than 0.</span>
                  }
                </div>
              }
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Calories *</span>
              <div class="relative">
                <input type="number" min="1" step="1" class="input pr-12" [ngModel]="comboCalories()" (ngModelChange)="comboCalories.set($event)"
                  (blur)="cTouchedCal.set(true)" placeholder="e.g. 210" />
                <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">kcal</span>
              </div>
              @if ((cTouchedCal() || (saveAttempted() && shouldValidateCombo())) && isCalInvalid(comboCalories())) {
                <span class="text-[11px] text-red-600">Calories must be 0 or greater.</span>
              }
            </label>

            <div class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-slate-500">Cost Category *</span>
              <div class="flex flex-wrap gap-2">
                @for (c of costOptions; track c.key) {
                  <button type="button" (click)="setComboCost(c.key)"
                    class="px-3 py-2 rounded-xl border text-xs font-semibold transition-colors"
                    [class]="comboCost() === c.key ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'">
                    {{ c.label }}
                  </button>
                }
              </div>
            </div>
          </div>

          @if (comboCost() !== 'Free') {
            <label class="flex flex-col gap-1 max-w-xs">
              <span class="text-xs font-semibold text-slate-500">Price (₹) *</span>
              <input type="number" min="1" step="any" class="input" [ngModel]="comboPrice()" (ngModelChange)="comboPrice.set($event)"
                (blur)="cTouchedPrice.set(true)" placeholder="e.g. 20" />
              @if ((cTouchedPrice() || (saveAttempted() && shouldValidateCombo())) && isPosNumInvalid(comboPrice())) {
                <span class="text-[11px] text-red-600">Price must be greater than 0.</span>
              }
            </label>
          }

          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-slate-500">Suitable Diet Types (select at least 1) *</span>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              @for (d of dietTypes(); track d) {
                <label class="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors"
                  [class]="comboDiets().includes(d) ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold' : 'border-slate-200 text-slate-700 hover:bg-slate-50'">
                  <input type="checkbox" class="accent-emerald-600" [checked]="comboDiets().includes(d)" (change)="toggleComboDiet(d)" />
                  <span class="truncate">{{ d }}</span>
                </label>
              }
            </div>
            @if (saveAttempted() && comboDiets().length === 0 && shouldValidateCombo()) {
              <span class="text-[11px] text-red-600">Select at least one suitable diet type.</span>
            }
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-slate-100">
            <span class="text-xs font-semibold text-slate-500">Status</span>
            <button type="button" (click)="comboActive.set(!comboActive())"
              class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
              [class]="comboActive() ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'">
              <span class="w-2.5 h-2.5 rounded-full" [class]="comboActive() ? 'bg-emerald-600' : 'bg-slate-400'"></span>
              <span>{{ comboActive() ? 'Active' : 'Inactive' }}</span>
            </button>
          </div>
        }
        </div>

        <div class="px-6 py-4 border-t border-slate-100 shrink-0 flex flex-col gap-3">
          @if (activeTabError()) {
            <p class="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{{ activeTabError() }}</p>
          }

          <div class="flex items-center justify-end gap-2">
            <button type="button" class="btn-outline" (click)="closeModal()" [disabled]="saving()">Cancel</button>
            <button type="button" class="btn-primary" (click)="save()" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save food' }}</button>
          </div>
        </div>
      </div>
    </div>
  }
  `
})
export class AdminFoodsComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);

  readonly pageSize = 20;
  readonly units = UNITS;
  readonly costOptions = COST_OPTIONS;

  dietTypes = signal<string[]>([]);

  search = signal('');
  filterDiet = signal('');
  filterCost = signal('');
  filterStatus = signal('');
  page = signal(1);

  items = signal<AdminFood[]>([]);
  total = signal(0);
  loaded = signal(false);
  loadError = signal('');
  successNotice = signal('');

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  rangeStart = computed(() => this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1);
  rangeEnd = computed(() => Math.min(this.total(), this.page() * this.pageSize));

  modalOpen = signal(false);
  editingId = signal<number | null>(null);
  activeTab = signal<FoodTab>('single');
  saveAttempted = signal(false);
  saving = signal(false);

  // Single food independent tab state
  singleCode = signal('Auto-generated');
  singleName = signal('');
  singleQty = signal<number | null>(null);
  singleUnit = signal('g');
  singleCalories = signal<number | null>(null);
  singleCost = signal<CostCategory>('Free');
  singlePrice = signal<number | null>(null);
  singleDiets = signal<string[]>([]);
  singleActive = signal(true);
  sTouchedName = signal(false);
  sTouchedQty = signal(false);
  sTouchedCal = signal(false);
  sTouchedPrice = signal(false);

  // Combo independent tab state
  comboCode = signal('Auto-generated');
  comboName = signal('');
  comboManualName = signal(false);
  comboItems = signal<DraftSubItem[]>([]);
  comboCalories = signal<number | null>(null);
  comboCost = signal<CostCategory>('Free');
  comboPrice = signal<number | null>(null);
  comboDiets = signal<string[]>([]);
  comboActive = signal(true);
  cTouchedName = signal(false);
  cTouchedCal = signal(false);
  cTouchedPrice = signal(false);

  singleError = signal('');
  comboError = signal('');
  generalError = signal('');

  singleTabHasError = computed(() => this.saveAttempted() && this.singleError().length > 0);
  comboTabHasError = computed(() => this.saveAttempted() && this.comboError().length > 0);
  activeTabError = computed(() => {
    if (this.generalError()) return this.generalError();
    return this.activeTab() === 'single' ? this.singleError() : this.comboError();
  });

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.loadMeta();
    effect(() => {
      this.poll.tick();
      untracked(() => this.load());
    });
  }

  costLabel(c: string): string {
    return COST_OPTIONS.find(x => x.key === c)?.label ?? c;
  }

  costChip(c: string): string {
    return COST_OPTIONS.find(x => x.key === c)?.chipCls ?? 'bg-slate-100 text-slate-700 border-slate-200';
  }

  onSearch(val: string) {
    this.search.set(val);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page.set(1); this.load(); }, 250);
  }

  onFilter() { this.page.set(1); this.load(); }

  clearFilters() {
    this.search.set('');
    this.filterDiet.set('');
    this.filterCost.set('');
    this.filterStatus.set('');
    this.page.set(1);
    this.load();
  }

  go(p: number) {
    if (p < 1 || p > this.totalPages()) return;
    this.page.set(p);
    this.load();
  }

  private loadMeta() {
    this.api.adminFoodMeta().subscribe({
      next: m => this.dietTypes.set(m.dietTypes),
      error: () => {}
    });
  }

  private load() {
    this.api.adminFoods({
      search: this.search().trim(),
      dietType: this.filterDiet(),
      costCategory: this.filterCost(),
      active: this.filterStatus(),
      page: this.page(),
      pageSize: this.pageSize
    }).subscribe({
      next: res => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.loaded.set(true);
        this.loadError.set('');
      },
      error: e => {
        this.loaded.set(true);
        this.loadError.set(errMsg(e, 'Could not load foods.'));
      }
    });
  }

  isPosNumInvalid(v: number | null): boolean {
    if (v === null || v === undefined || (v as unknown as string) === '') return true;
    const n = Number(v);
    return Number.isNaN(n) || n <= 0;
  }

  isCalInvalid(v: number | null): boolean {
    if (v === null || v === undefined || (v as unknown as string) === '') return true;
    const n = Number(v);
    return Number.isNaN(n) || !Number.isInteger(n) || n < 0;
  }

  isSingleFilled(): boolean {
    return this.singleName().trim() !== ''
      || (this.singleQty() !== null && (this.singleQty() as unknown as string) !== '')
      || this.singleUnit() !== 'g'
      || (this.singleCalories() !== null && (this.singleCalories() as unknown as string) !== '')
      || this.singleCost() !== 'Free'
      || (this.singlePrice() !== null && (this.singlePrice() as unknown as string) !== '')
      || this.singleDiets().length > 0
      || !this.singleActive();
  }

  isComboFilled(): boolean {
    const rows = this.comboItems();
    return this.comboName().trim() !== ''
      || rows.length !== 2
      || rows.some(it => it.itemName.trim() !== '' || (it.quantity !== null && (it.quantity as unknown as string) !== '') || it.unit !== 'g')
      || (this.comboCalories() !== null && (this.comboCalories() as unknown as string) !== '')
      || this.comboCost() !== 'Free'
      || (this.comboPrice() !== null && (this.comboPrice() as unknown as string) !== '')
      || this.comboDiets().length > 0
      || !this.comboActive();
  }

  shouldValidateSingle(): boolean {
    return this.editingId() !== null || this.isSingleFilled();
  }

  shouldValidateCombo(): boolean {
    return this.editingId() !== null || this.isComboFilled();
  }

  private autoNameFromItems(rows: DraftSubItem[]): string {
    return rows.map(r => r.itemName.trim()).filter(Boolean).join(' + ');
  }

  private syncComboAutoName() {
    if (!this.comboManualName()) this.comboName.set(this.autoNameFromItems(this.comboItems()));
  }

  onComboNameInput(val: string) {
    this.comboName.set(val);
    if (val.trim() === '') {
      this.comboManualName.set(false);
      this.comboName.set(this.autoNameFromItems(this.comboItems()));
    } else {
      this.comboManualName.set(true);
    }
  }

  onComboItemNameChange(idx: number, val: string) {
    const list = [...this.comboItems()];
    list[idx] = { ...list[idx], itemName: val };
    this.comboItems.set(list);
    this.syncComboAutoName();
  }

  onComboItemQtyChange(idx: number, val: number | null) {
    const list = [...this.comboItems()];
    list[idx] = { ...list[idx], quantity: val };
    this.comboItems.set(list);
  }

  markComboItemTouched(idx: number, field: 'name' | 'qty') {
    const list = [...this.comboItems()];
    if (!list[idx]) return;
    list[idx] = field === 'name' ? { ...list[idx], nameTouched: true } : { ...list[idx], qtyTouched: true };
    this.comboItems.set(list);
  }

  addComboItemRow() {
    this.comboItems.set([...this.comboItems(), { itemName: '', quantity: null, unit: 'g' }]);
  }

  removeComboItemRow(idx: number) {
    if (this.comboItems().length <= 2) return;
    this.comboItems.set(this.comboItems().filter((_, i) => i !== idx));
    this.syncComboAutoName();
  }

  setSingleCost(c: CostCategory) {
    this.singleCost.set(c);
    if (c === 'Free') { this.singlePrice.set(null); this.sTouchedPrice.set(false); }
  }

  setComboCost(c: CostCategory) {
    this.comboCost.set(c);
    if (c === 'Free') { this.comboPrice.set(null); this.cTouchedPrice.set(false); }
  }

  toggleSingleDiet(d: string) {
    const cur = this.singleDiets();
    this.singleDiets.set(cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d]);
  }

  toggleComboDiet(d: string) {
    const cur = this.comboDiets();
    this.comboDiets.set(cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d]);
  }

  openAdd() {
    this.loadMeta();
    this.editingId.set(null);
    this.activeTab.set('single');
    this.saveAttempted.set(false);
    this.generalError.set('');
    this.singleError.set('');
    this.comboError.set('');

    this.singleCode.set('Auto-generated');
    this.singleName.set('');
    this.singleQty.set(null);
    this.singleUnit.set('g');
    this.singleCalories.set(null);
    this.singleCost.set('Free');
    this.singlePrice.set(null);
    this.singleDiets.set([]);
    this.singleActive.set(true);
    this.sTouchedName.set(false);
    this.sTouchedQty.set(false);
    this.sTouchedCal.set(false);
    this.sTouchedPrice.set(false);

    this.comboCode.set('Auto-generated');
    this.comboManualName.set(false);
    this.comboName.set('');
    this.comboItems.set([
      { itemName: '', quantity: null, unit: 'g' },
      { itemName: '', quantity: null, unit: 'g' }
    ]);
    this.comboCalories.set(null);
    this.comboCost.set('Free');
    this.comboPrice.set(null);
    this.comboDiets.set([]);
    this.comboActive.set(true);
    this.cTouchedName.set(false);
    this.cTouchedCal.set(false);
    this.cTouchedPrice.set(false);

    this.modalOpen.set(true);
  }

  openEdit(f: AdminFood) {
    this.loadMeta();
    this.editingId.set(f.id);
    this.saveAttempted.set(false);
    this.generalError.set('');
    this.singleError.set('');
    this.comboError.set('');

    const isCombo = f.items.length >= 2;
    this.activeTab.set(isCombo ? 'combo' : 'single');

    if (!isCombo) {
      const it = f.items[0];
      this.singleCode.set(f.code);
      this.singleName.set(f.name);
      this.singleQty.set(it ? it.quantity : null);
      this.singleUnit.set(it?.unit ?? 'g');
      this.singleCalories.set(f.caloriesPerUnit);
      this.singleCost.set(f.costCategory);
      this.singlePrice.set(f.costCategory === 'Free' ? null : f.price);
      this.singleDiets.set([...f.dietTypes]);
      this.singleActive.set(f.isActive);
      this.sTouchedName.set(false);
      this.sTouchedQty.set(false);
      this.sTouchedCal.set(false);
      this.sTouchedPrice.set(false);
    } else {
      this.comboCode.set(f.code);
      this.comboManualName.set(true);
      this.comboName.set(f.name);
      this.comboItems.set(f.items.map(i => ({ itemName: i.itemName, quantity: i.quantity, unit: i.unit })));
      this.comboCalories.set(f.caloriesPerUnit);
      this.comboCost.set(f.costCategory);
      this.comboPrice.set(f.costCategory === 'Free' ? null : f.price);
      this.comboDiets.set([...f.dietTypes]);
      this.comboActive.set(f.isActive);
      this.cTouchedName.set(false);
      this.cTouchedCal.set(false);
      this.cTouchedPrice.set(false);
    }

    this.modalOpen.set(true);
  }

  closeModal() { if (!this.saving()) this.modalOpen.set(false); }

  private validateSingle(): { payload?: SaveAdminFoodRequest; error?: string } {
    const name = this.singleName().trim();
    if (!name) return { error: 'Food name is required.' };
    if (this.isPosNumInvalid(this.singleQty())) return { error: 'Quantity must be greater than 0.' };
    const unit = this.singleUnit();
    if (!UNITS.includes(unit)) return { error: 'Select a valid unit (pcs, g, or ml).' };
    if (this.isCalInvalid(this.singleCalories())) return { error: 'Calories must be a whole number 0 or greater.' };

    const cost = this.singleCost();
    let price = 0;
    if (cost !== 'Free') {
      if (this.isPosNumInvalid(this.singlePrice())) return { error: 'Price must be greater than 0.' };
      price = Number(this.singlePrice());
    }
    const diets = this.singleDiets();
    if (diets.length === 0) return { error: 'Select at least one suitable diet type.' };

    return {
      payload: {
        name,
        caloriesPerUnit: Math.round(Number(this.singleCalories())),
        costCategory: cost,
        price,
        dietTypes: diets,
        items: [{ itemName: name, quantity: Number(this.singleQty()), unit, sortOrder: 0 }],
        isActive: this.singleActive(),
        isCombo: false
      }
    };
  }

  private validateCombo(): { payload?: SaveAdminFoodRequest; error?: string } {
    const rows = this.comboItems();
    if (rows.length < 2) return { error: 'A combo food requires at least 2 items.' };

    const seen = new Set<string>();
    const cleanItems: FoodSubItem[] = [];
    for (let i = 0; i < rows.length; i++) {
      const itemName = (rows[i].itemName ?? '').trim();
      if (!itemName) return { error: 'Every item row requires an item name.' };
      const lower = itemName.toLowerCase();
      if (seen.has(lower)) return { error: `Duplicate item '${itemName}' inside the same combo.` };
      seen.add(lower);
      if (this.isPosNumInvalid(rows[i].quantity)) return { error: `Quantity for '${itemName}' must be greater than 0.` };
      const unit = rows[i].unit;
      if (!UNITS.includes(unit)) return { error: 'Select a valid unit (pcs, g, or ml).' };
      cleanItems.push({ itemName, quantity: Number(rows[i].quantity), unit, sortOrder: i });
    }

    const name = this.comboName().trim();
    if (!name) return { error: 'Food name is required.' };
    if (this.isCalInvalid(this.comboCalories())) return { error: 'Calories must be a whole number 0 or greater.' };

    const cost = this.comboCost();
    let price = 0;
    if (cost !== 'Free') {
      if (this.isPosNumInvalid(this.comboPrice())) return { error: 'Price must be greater than 0.' };
      price = Number(this.comboPrice());
    }
    const diets = this.comboDiets();
    if (diets.length === 0) return { error: 'Select at least one suitable diet type.' };

    return {
      payload: {
        name,
        caloriesPerUnit: Math.round(Number(this.comboCalories())),
        costCategory: cost,
        price,
        dietTypes: diets,
        items: cleanItems,
        isActive: this.comboActive(),
        isCombo: true
      }
    };
  }

  save() {
    this.saveAttempted.set(true);
    this.generalError.set('');
    this.singleError.set('');
    this.comboError.set('');

    const editId = this.editingId();
    if (editId !== null) {
      const res = this.activeTab() === 'single' ? this.validateSingle() : this.validateCombo();
      if (res.error || !res.payload) {
        if (this.activeTab() === 'single') this.singleError.set(res.error ?? 'Check form fields.');
        else this.comboError.set(res.error ?? 'Check form fields.');
        return;
      }
      this.saving.set(true);
      this.api.updateAdminFood(editId, res.payload).subscribe({
        next: saved => {
          this.saving.set(false);
          this.modalOpen.set(false);
          this.successNotice.set(`Updated ${saved.code} (${saved.name}).`);
          this.load();
        },
        error: e => {
          this.saving.set(false);
          const msg = errMsg(e, 'Could not update food.');
          if (this.activeTab() === 'single') this.singleError.set(msg);
          else this.comboError.set(msg);
        }
      });
      return;
    }

    const singleFilled = this.isSingleFilled();
    const comboFilled = this.isComboFilled();
    if (!singleFilled && !comboFilled) {
      this.generalError.set('Fill at least one tab');
      return;
    }

    const payloads: SaveAdminFoodRequest[] = [];
    let singleRes: { payload?: SaveAdminFoodRequest; error?: string } | null = null;
    let comboRes: { payload?: SaveAdminFoodRequest; error?: string } | null = null;

    if (singleFilled) {
      singleRes = this.validateSingle();
      if (singleRes.error) this.singleError.set(singleRes.error);
      else if (singleRes.payload) payloads.push(singleRes.payload);
    }

    if (comboFilled) {
      comboRes = this.validateCombo();
      if (comboRes.error) this.comboError.set(comboRes.error);
      else if (comboRes.payload) payloads.push(comboRes.payload);
    }

    if ((singleFilled && singleRes?.error) || (comboFilled && comboRes?.error)) {
      if (singleFilled && singleRes?.error) this.activeTab.set('single');
      else if (comboFilled && comboRes?.error) this.activeTab.set('combo');
      return;
    }

    if (payloads.length === 2 &&
        payloads[0].name.toLowerCase() === payloads[1].name.toLowerCase() &&
        payloads[0].costCategory === payloads[1].costCategory) {
      this.comboError.set(`Both entries cannot share the same food name '${payloads[1].name}' and cost category '${this.costLabel(payloads[1].costCategory)}'.`);
      this.activeTab.set('combo');
      return;
    }

    this.saving.set(true);
    this.api.createAdminFoodsBatch(payloads).subscribe({
      next: created => {
        this.saving.set(false);
        this.modalOpen.set(false);
        const ids = created.map(f => `${f.code} (${f.name})`).join(' and ');
        this.successNotice.set(`Saved ${ids}.`);
        this.load();
      },
      error: e => {
        this.saving.set(false);
        this.generalError.set(errMsg(e, 'Could not save food(s).'));
      }
    });
  }
}
