import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { ConfirmService } from '../../core/confirm.service';
import { errMsg } from '../../core/auth.interceptor';
import { FeedbackRating, MealFeedback, MealRow } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { timeOf, todayLong } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

type Resp = 'Fully' | 'Partially' | 'NotConsumed';
interface Draft { response: Resp | ''; reason: string; }
const OPTIONS: { v: Resp; l: string }[] = [{ v: 'Fully', l: 'Fully consumed' }, { v: 'Partially', l: 'Partially consumed' }, { v: 'NotConsumed', l: 'Not consumed' }];
const FROM_LABEL: Record<string, Resp> = { 'Fully consumed': 'Fully', 'Partially consumed': 'Partially', 'Not consumed': 'NotConsumed' };
const RATINGS: FeedbackRating[] = ['Poor', 'Fair', 'Good', 'Very Good', 'Excellent'];

@Component({
  selector: 'app-consumption',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Consumption Report</h1>
        <p class="text-sm text-slate-500 mt-0.5">{{ today }} · confirm each delivered meal, then report how much the patient consumed</p>
      </div>
      <input class="input w-72" name="q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search by UHID, IP No or name…" aria-label="Search" />
    </div>

    @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }

    <div class="card overflow-hidden">
      <div class="px-5 pt-3 border-b border-slate-100 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        @for (s of slots(); track s) {
          <button type="button" (click)="slot.set(s)" class="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors"
            [class]="s === slot() ? 'text-emerald-700 border-emerald-600' : 'text-slate-400 border-transparent hover:text-slate-600'">
            {{ s }}
            @if (toReport(s) > 0) { <span class="text-[11px] rounded-full px-1.5 py-0.5" [class]="s === slot() ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'">{{ toReport(s) }}</span> }
          </button>
        }
      </div>

      <div class="overflow-x-auto overflow-y-hidden">
        <table class="w-full" style="min-width:1100px">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Bed No.</th><th class="th">Condition</th>
            <th class="th">Food provided</th><th class="th">Consumption status</th><th class="th">Reason</th><th class="th">Action</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">
            @for (m of rows(); track m.id) {
              @let reported = !!m.response && !editing().has(m.id);
              @let canAct = m.stage === 'Received';
              @let d = draftOf(m);
              @let needsReason = d.response === 'Partially' || d.response === 'NotConsumed';
              <tr class="hover:bg-slate-50 transition-colors align-top">
                <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ m.patient }}</p><p class="text-xs font-mono text-slate-500">{{ m.uhid }}</p></td>
                <td class="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{{ m.ipNo }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ m.bed }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 max-w-[200px]">{{ m.condition }}</td>
                <td class="px-4 py-3.5 text-sm text-slate-700 min-w-[200px]">
                  <span>{{ m.food }}</span>
                  @if (m.isRevised && m.stage !== 'Delivered' && m.stage !== 'Received') {
                    <span class="chip bg-amber-50 text-amber-700 border-amber-200 ml-2">Revised</span>
                  }
                </td>
                <td class="px-4 py-3.5 min-w-[190px]">
                  @if (!canAct) {
                    <select disabled class="input w-full bg-slate-50 text-slate-400 cursor-not-allowed" [attr.aria-label]="'Consumption status for ' + m.patient">
                      <option>{{ m.stage === 'Delivered' ? 'Confirm receipt first' : 'Awaiting delivery' }}</option>
                    </select>
                  } @else {
                    <select class="input w-full" [disabled]="reported" [ngModel]="d.response" (ngModelChange)="pick(m, $event)" [attr.aria-label]="'Consumption status for ' + m.patient" name="r{{ m.id }}">
                      <option value="">Select…</option>
                      @for (o of options; track o.v) { <option [value]="o.v">{{ o.l }}</option> }
                    </select>
                  }
                  @if (m.deliveredAtUtc) { <p class="text-[11px] text-slate-400 mt-1">Delivered to ward {{ time(m.deliveredAtUtc) }}</p> }
                </td>
                <td class="px-4 py-3.5 min-w-[220px]">
                  @if (!canAct) { <span class="text-slate-300">—</span> }
                  @else if (d.response === 'Fully') { <span class="text-slate-500 px-1">-</span> }
                  @else {
                    <div class="flex flex-col gap-1">
                      <button type="button" [disabled]="!d.response" (click)="openReason(m)" class="px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors w-fit"
                        [class]="!d.response ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed' : d.reason.trim() ? 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100' : 'text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100'">
                        {{ d.reason.trim() ? (reported ? 'View reason' : 'View / edit reason') : 'Add reason (required)' }}
                      </button>
                      @if (d.reason.trim()) { <p class="text-xs text-slate-500 truncate max-w-[200px]" [title]="d.reason">{{ d.reason }}</p> }
                    </div>
                  }
                </td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  @switch (true) {
                    @case (m.stage === 'Delivered') {
                      <button type="button" class="btn-primary py-1.5 px-4" [disabled]="busy() === m.id" (click)="receive(m)">Confirm receipt</button>
                    }
                    @case (!canAct) { <span class="chip bg-slate-100 text-slate-500 border-slate-200">Awaiting delivery</span> }
                    @case (reported) {
                      @let fb = feedbackOf(m);
                      <div class="flex flex-col gap-1.5">
                        <div class="flex items-center gap-2">
                          <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Reported {{ m.reportedAtUtc ? time(m.reportedAtUtc) : '' }}</span>
                          <button type="button" class="text-xs font-semibold text-emerald-700 hover:text-emerald-900" (click)="edit(m)">Edit</button>
                        </div>
                        @if (fb) {
                          <button type="button" (click)="openFeedback(m)" class="chip bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 w-fit cursor-pointer">Feedback: {{ fb.rating }}</button>
                        } @else {
                          <button type="button" (click)="openFeedback(m)" class="chip bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 w-fit cursor-pointer">Feedback pending</button>
                        }
                      </div>
                    }
                    @default {
                      <button type="button" class="btn-primary py-1.5 px-4" [disabled]="!d.response || (needsReason && !d.reason.trim()) || busy() === m.id" (click)="submit(m)">Submit</button>
                    }
                  }
                  @if (rowError()[m.id]) { <p class="text-xs text-red-600 mt-1 max-w-[180px] whitespace-normal">{{ rowError()[m.id] }}</p> }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8" class="py-12 text-center text-slate-400 text-sm">{{ loaded() ? 'No patients in your wards have a ' + slot() + ' meal today.' : 'Loading…' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (feedbackFor(); as fm) {
      @let saved = feedbackOf(fm);
      <div id="food-quality-feedback" class="card p-6 flex flex-col gap-4 fade-in">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Food quality feedback</h2>
            <p class="text-xs text-slate-500 mt-0.5">Ask the patient about today's food quality.</p>
            <p class="text-xs text-slate-400 mt-1">{{ fm.patient }} · {{ fm.uhid }} · {{ fm.slot }}</p>
          </div>
          <button type="button" class="text-slate-400 hover:text-slate-700" aria-label="Close food quality feedback" (click)="feedbackFor.set(null)">
            <app-icon name="x" />
          </button>
        </div>

        @if (saved) {
          <div class="flex flex-col gap-3">
            <div>
              <p class="text-xs font-semibold text-slate-600 mb-1.5">Overall food quality</p>
              <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">{{ saved.rating }}</span>
            </div>
            <div>
              <p class="text-xs font-semibold text-slate-600 mb-1">Comments</p>
              @if (saved.comment) {
                <p class="text-sm text-slate-700 whitespace-pre-line bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">{{ saved.comment }}</p>
              } @else {
                <p class="text-sm text-slate-400 italic">No comments entered.</p>
              }
            </div>
            <div class="flex items-center justify-between gap-3 pt-1">
              <span class="text-xs text-slate-400">Submitted {{ time(saved.submittedAtUtc) }}</span>
              <button type="button" class="btn-outline" (click)="feedbackFor.set(null)">Close</button>
            </div>
          </div>
        } @else {
          <div class="flex flex-col gap-4">
            <div>
              <p class="text-xs font-semibold text-slate-600 mb-2">Overall food quality <span class="text-red-500">*</span></p>
              <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Overall food quality">
                @for (r of ratings; track r) {
                  <button type="button" role="radio" [attr.aria-checked]="feedbackRating() === r"
                    (click)="pickRating(r)"
                    class="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                    [class]="feedbackRating() === r ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'">
                    {{ r }}
                  </button>
                }
              </div>
              @if (feedbackError()) {
                <p class="text-xs text-red-600 mt-1.5">{{ feedbackError() }}</p>
              }
            </div>

            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <label class="text-xs font-semibold text-slate-600" for="fb-comment">Comments <span class="font-normal text-slate-400">(optional)</span></label>
                <span class="text-[11px] text-slate-400">{{ feedbackComment().length }} / 500</span>
              </div>
              <textarea id="fb-comment" name="fbComment" rows="3" maxlength="500"
                class="input w-full resize-none"
                [ngModel]="feedbackComment()" (ngModelChange)="feedbackComment.set($event)"
                placeholder="Share any comments from the patient about taste, temperature, or portion…"></textarea>
            </div>

            <div class="flex items-center justify-end gap-2">
              <button type="button" class="btn-outline" [disabled]="feedbackBusy()" (click)="feedbackFor.set(null)">Close</button>
              <button type="button" class="btn-primary" [disabled]="feedbackBusy()" (click)="submitFeedback(fm)">
                {{ feedbackBusy() ? 'Submitting…' : 'Submit feedback' }}
              </button>
            </div>
          </div>
        }
      </div>
    }

    <p class="text-xs text-slate-400">Consumption unlocks after the Transport team marks the meal delivered and you confirm receipt. A reason is required for partially consumed and not consumed.</p>
  </div>

  @if (reasonFor(); as rm) {
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" (click)="reasonFor.set(null)">
      <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 flex flex-col gap-4 fade-in" (click)="$event.stopPropagation()">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-lg font-bold text-slate-900">{{ readOnly(rm) ? 'Reason' : 'Enter reason' }}</p>
            <p class="text-xs text-slate-400 mt-0.5">{{ rm.patient }} · {{ rm.uhid }} · {{ rm.slot }} · {{ labelOf(draftOf(rm).response) }}</p>
          </div>
          <button type="button" class="text-slate-400 hover:text-slate-700" aria-label="Close" (click)="reasonFor.set(null)"><app-icon name="x" /></button>
        </div>
        <textarea class="input resize-none" rows="6" name="reasontxt" [(ngModel)]="reasonText" [readOnly]="readOnly(rm)" placeholder="Why was the meal not fully consumed?" aria-label="Reason description"></textarea>
        <div class="flex justify-end gap-2">
          @if (readOnly(rm)) { <button type="button" class="btn-primary" (click)="reasonFor.set(null)">Close</button> }
          @else {
            <button type="button" class="btn-outline" (click)="reasonFor.set(null)">Cancel</button>
            <button type="button" class="btn-primary" [disabled]="!reasonText.trim()" (click)="saveReason(rm)">Save reason</button>
          }
        </div>
      </div>
    </div>
  }`
})
export class ConsumptionComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);
  private confirm = inject(ConfirmService);

  today = todayLong(); time = timeOf; options = OPTIONS; ratings = RATINGS;
  meals = signal<MealRow[]>([]);
  feedbacks = signal<MealFeedback[]>([]);
  feedbackFor = signal<MealRow | null>(null);
  feedbackRating = signal<FeedbackRating | ''>('');
  feedbackComment = signal('');
  feedbackError = signal('');
  feedbackBusy = signal(false);
  slots = signal<string[]>(['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime']);
  slot = signal('Breakfast');
  q = signal('');
  loaded = signal(false);
  error = signal('');
  busy = signal<number | null>(null);
  rowError = signal<Record<number, string>>({});
  editing = signal<Set<number>>(new Set());
  drafts = signal<Record<number, Draft>>({});
  reasonFor = signal<MealRow | null>(null);
  reasonText = '';

  rows = computed(() => {
    const s = this.q().trim().toLowerCase();
    return this.meals().filter(m => m.slot === this.slot() && (!s || [m.patient, m.uhid, m.ipNo].some(v => v.toLowerCase().includes(s))));
  });
  toReport = (slot: string) => this.meals().filter(m => m.slot === slot && (m.stage === 'Delivered' || (m.stage === 'Received' && !m.response))).length;

  constructor() {
    this.api.lookups().subscribe(l => { this.slots.set(l.slots); });
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  private load() {
    this.api.meals().subscribe({
      next: m => { this.meals.set(m); this.error.set(''); this.loaded.set(true); },
      error: e => { this.error.set(errMsg(e, 'Could not load meals.')); this.loaded.set(true); }
    });
    this.api.mealFeedbacks().subscribe({ next: f => this.feedbacks.set(f), error: () => {} });
  }

  feedbackOf(m: MealRow): MealFeedback | null {
    return this.feedbacks().find(f => f.patientId === m.patientId && f.orderId === m.orderId && f.dayNumber === m.day && f.mealSlot === m.slot) ?? null;
  }

  openFeedback(m: MealRow) {
    this.feedbackFor.set(m);
    this.feedbackRating.set('');
    this.feedbackComment.set('');
    this.feedbackError.set('');
    setTimeout(() => document.getElementById('food-quality-feedback')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }

  pickRating(r: FeedbackRating) {
    this.feedbackRating.set(r);
    this.feedbackError.set('');
  }

  submitFeedback(m: MealRow) {
    const r = this.feedbackRating();
    if (!r) {
      this.feedbackError.set('Please select an overall food quality rating.');
      return;
    }
    this.feedbackBusy.set(true);
    this.feedbackError.set('');
    const comment = this.feedbackComment().trim() || null;
    this.api.submitMealFeedback(m.id, r, comment).subscribe({
      next: created => {
        this.feedbackBusy.set(false);
        this.feedbacks.update(list => [created, ...list]);
      },
      error: e => {
        this.feedbackBusy.set(false);
        this.feedbackError.set(errMsg(e));
      }
    });
  }

  draftOf(m: MealRow): Draft {
    return this.drafts()[m.id] ?? (m.response ? { response: FROM_LABEL[m.response] ?? '', reason: m.reason ?? '' } : { response: '', reason: '' });
  }
  private setDraft(m: MealRow, v: Partial<Draft>) { this.drafts.update(d => ({ ...d, [m.id]: { ...this.draftOf(m), ...v } })); }
  labelOf = (r: Resp | '') => OPTIONS.find(o => o.v === r)?.l ?? '';
  readOnly = (m: MealRow) => !!m.response && !this.editing().has(m.id);

  pick(m: MealRow, v: Resp | '') { this.setDraft(m, { response: v, reason: v === 'Fully' ? '' : this.draftOf(m).reason }); }
  openReason(m: MealRow) { this.reasonText = this.draftOf(m).reason; this.reasonFor.set(m); }
  saveReason(m: MealRow) { this.setDraft(m, { reason: this.reasonText.trim() }); this.reasonFor.set(null); }
  edit(m: MealRow) { this.setDraft(m, this.draftOf(m)); this.editing.update(s => new Set(s).add(m.id)); }

  async receive(m: MealRow) {
    if (!(await this.confirm.ask({ title: 'Confirm receipt?', message: `${m.patient} · ${m.slot} meal received at the ward.`, confirmText: 'Confirm' }))) return;
    this.busy.set(m.id); this.setErr(m.id, '');
    this.api.receiveMeal(m.id).subscribe({ next: () => { this.busy.set(null); this.load(); this.poll.refreshNow(); }, error: e => { this.busy.set(null); this.setErr(m.id, errMsg(e)); } });
  }

  async submit(m: MealRow) {
    const d = this.draftOf(m); if (!d.response) return;
    if (!(await this.confirm.ask({ title: 'Submit consumption report?', message: `${m.patient} · ${m.slot}: ${this.labelOf(d.response)}.`, confirmText: 'Submit' }))) return;
    this.busy.set(m.id); this.setErr(m.id, '');
    this.api.reportConsumption(m.id, d.response, d.response === 'Fully' ? null : d.reason.trim()).subscribe({
      next: () => {
        this.busy.set(null);
        this.drafts.update(x => { const n = { ...x }; delete n[m.id]; return n; });
        this.editing.update(s => { const n = new Set(s); n.delete(m.id); return n; });
        this.load();
        this.openFeedback(m);
      },
      error: e => { this.busy.set(null); this.setErr(m.id, errMsg(e)); }
    });
  }
  private setErr(id: number, t: string) { this.rowError.update(x => ({ ...x, [id]: t })); }
}
