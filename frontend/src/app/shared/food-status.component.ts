import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { FoodStatus, MealFeedback, MealStatus } from '../core/models';
import { feedbackRatingClass, responseClass, slotKey } from '../core/util';
import { IconComponent } from './icon.component';

interface Step { label: string; sub: string; state: 'done' | 'current' | 'declined' | 'pending'; }

/** Read-only milestone tracker + meal slots for one diet order (the "Food Status" tab). */
@Component({
  selector: 'app-food-status',
  imports: [RouterLink, IconComponent],
  template: `
  <div class="card p-5">
    <div class="flex items-center justify-between gap-3 mb-4">
      <h2 class="font-semibold text-slate-800">Food Status</h2>
      @if (order(); as o) { <span class="text-xs text-slate-400 text-right">{{ o.summary }}</span> }
    </div>

    @if (!order()) {
      <div class="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
        <p class="text-sm font-medium text-slate-700">No doctor review yet</p>
        <p class="text-xs text-slate-400 mt-1">Prescribe the diet in the Diet Planning tab. Tracking starts as soon as the review is placed.</p>
      </div>
    } @else {
      <div class="grid gap-3" [style.grid-template-columns]="'repeat(' + steps().length + ',minmax(0,1fr))'">
        @for (st of steps(); track st.label; let i = $index) {
          <div class="min-w-0">
            <div class="flex items-center">
              <span class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" [class]="circle(st.state)">
                @switch (st.state) {
                  @case ('done') { <app-icon name="check" size="w-4 h-4" /> }
                  @case ('declined') { <app-icon name="x" size="w-4 h-4" /> }
                  @default { <span>{{ i + 1 }}</span> }
                }
              </span>
              @if (i < steps().length - 1) { <span class="flex-1 h-px mx-2" [class]="st.state === 'done' ? 'bg-emerald-600' : 'bg-slate-200'"></span> }
            </div>
            <p class="text-xs font-semibold mt-2" [class]="st.state === 'pending' ? 'text-slate-400' : 'text-slate-800'">{{ st.label }}</p>
            <p class="text-xs mt-0.5" [class]="st.state === 'declined' ? 'text-red-600' : 'text-slate-400'">{{ st.sub }}</p>
          </div>
        }
      </div>

      @let o = order()!;
      @if (o.confirmation === 'Declined') {
        <div class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-4">
          <p class="text-sm text-red-700">@if (viewer() === 'doctor') {Patient declined the {{ divLabel() }} category. The nurse raised the query with the dietitian, who has asked you about it. Respond, then place a revised review if the category changes.} @else {Patient declined the {{ divLabel() }} category and a query was raised with the dietitian. The chart can be revised and sent to the nurse again.}</p>
          @if (o.declinedQueryId && viewer() !== 'doctor') {
            <a [routerLink]="['/' + viewer() + '/queries', o.declinedQueryId]" class="btn-primary flex-shrink-0 py-1.5 px-4">View query</a>
          }
        </div>
      } @else if (o.mode === 'Npo' && o.frozen) {
        <div class="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">NPO: nothing to deliver, so there is no meal tracking for this review.</div>
      } @else if (!o.frozen) {
        <div class="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">{{ waitMsg() }}</div>
      } @else {
        <div class="mt-5 pt-4 border-t border-slate-100">
          <div class="flex items-center justify-between gap-3 flex-wrap mb-3">
            <p class="text-xs font-semibold text-slate-600">Meals prescribed by the dietitian</p>
            <div class="flex gap-1.5 flex-wrap">
              @for (d of dayList(); track d) {
                <button type="button" [disabled]="o.currentDay != null && d > o.currentDay" (click)="day.set(d)"
                  class="px-3 py-1 rounded-full text-xs font-medium border transition-colors"
                  [class]="d === activeDay() ? 'bg-emerald-600 text-white border-emerald-600' : (o.currentDay != null && d > o.currentDay) ? 'border-slate-100 text-slate-300 cursor-not-allowed' : 'border-slate-200 text-slate-600 hover:bg-slate-50'">Day {{ d }}</button>
              }
            </div>
          </div>
          <div class="grid grid-cols-3 gap-3">
            @for (m of dayMeals(); track m.slot) {
              <div class="rounded-xl border px-3 py-2.5" [class]="m.delivered ? 'border-slate-200 bg-slate-50' : 'border-dashed border-slate-200'">
                <p class="text-xs font-semibold text-slate-700">{{ m.slot }}</p>
                <p class="text-xs text-slate-500 mt-0.5">{{ m.food }}</p>
                @if (!m.delivered) { <p class="text-xs text-slate-400 mt-1">{{ pendingText(m) }}</p> }
                @else {
                  <p class="text-xs text-emerald-600 font-medium mt-1">Delivered</p>
                  @if (m.response) { <span class="chip mt-1.5" [class]="resp(m.response)">{{ m.response }}</span> }
                  @else { <p class="text-xs text-slate-400 mt-1.5">Awaiting nurse report</p> }
                  @if (m.reason) { <p class="text-xs text-slate-500 mt-1.5 leading-snug">“{{ m.reason }}”</p> }
                  @if (feedbackFor(m); as fb) {
                    <div class="mt-2 pt-2 border-t border-slate-200/70">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[11px] font-medium text-slate-400">Feedback</span>
                        <span class="chip text-[11px]" [class]="fbChip(fb.rating)">{{ fb.rating }}</span>
                      </div>
                      @if (fb.comment) { <p class="text-xs text-slate-600 mt-1 leading-snug">{{ fb.comment }}</p> }
                    </div>
                  }
                }
              </div>
            } @empty {
              <p class="col-span-3 text-xs text-slate-400">No meals scheduled for today.</p>
            }
          </div>
        </div>
      }
    }
  </div>`
})
export class FoodStatusComponent {
  private api = inject(ApiService);
  order = input<FoodStatus | null>(null);
  patientId = input<number | null>(null);
  viewer = input<'doctor' | 'dietitian' | 'nurse'>('doctor');
  day = signal<number | null>(null);
  feedbacks = signal<MealFeedback[]>([]);
  resp = responseClass;
  fbChip = feedbackRatingClass;

  constructor() {
    effect(() => {
      const pid = this.patientId();
      const oid = this.order()?.orderId;
      const v = this.viewer();
      if (!pid || !oid || (v !== 'doctor' && v !== 'dietitian')) {
        untracked(() => this.feedbacks.set([]));
        return;
      }
      untracked(() => {
        this.api.patientFeedback(pid).subscribe({
          next: list => this.feedbacks.set(list),
          error: () => this.feedbacks.set([])
        });
      });
    });
  }

  feedbackFor(m: MealStatus): MealFeedback | null {
    const o = this.order();
    if (!o) return null;
    return this.feedbacks().find(f => f.orderId === o.orderId && f.dayNumber === m.day && slotKey(f.mealSlot) === slotKey(m.slot)) ?? null;
  }

  activeDay = computed(() => this.day() ?? this.order()?.currentDay ?? null);
  dayList = computed(() => Array.from({ length: this.order()?.days ?? 0 }, (_, i) => i + 1));
  dayMeals = computed(() => { const d = this.activeDay(); return d == null ? [] : (this.order()?.meals ?? []).filter(m => m.day === d); });
  divLabel = computed(() => ({ Free: 'Free of cost', Payable: 'Payable', Subsidized: 'Subsidized' } as Record<string, string>)[this.order()?.division ?? ''] ?? '');

  pendingText(m: MealStatus) {
    return ({ Pending: 'Kitchen yet to prepare', Prepared: 'Prepared · awaiting dispatch', Dispatched: 'On the way to the ward' } as Record<string, string>)[m.stage] ?? 'Pending delivery';
  }

  circle(s: Step['state']) {
    return s === 'done' ? 'bg-emerald-600 text-white'
      : s === 'current' ? 'bg-white text-emerald-700 border-2 border-emerald-600'
      : s === 'declined' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-400';
  }

  waitMsg = computed(() => {
    const o = this.order(); if (!o) return '';
    if (!o.chartPrescribed) return 'Waiting for the dietitian to prescribe the chart.';
    if (o.mode === 'Oral' && o.confirmation === 'Pending') return 'The dietitian has sent the chart to the nurse. Waiting for the patient to confirm the category.';
    if (o.mode === 'Npo') return 'The NPO instruction has been sent to the nurse. Waiting for the nurse to acknowledge it.';
    return 'Ready. Waiting for the dietitian to freeze the chart and send it to the kitchen. Meals appear here after that.';
  });

  steps = computed<Step[]>(() => {
    const o = this.order(); if (!o) return [];
    const oral = o.mode === 'Oral', npo = o.mode === 'Npo';
    const n = o.slots.length;
    const today = o.currentDay != null ? o.meals.filter(m => m.day === o.currentDay) : [];
    const anyDelivered = o.meals.some(m => m.delivered);
    const anyReported = o.meals.some(m => m.response);
    const raw: { label: string; done: boolean; declined?: boolean; sub: string }[] = [
      { label: 'Doctor Review', done: true, sub: 'By doctor' },
      { label: 'Chart Prescribed', done: o.chartPrescribed, sub: o.chartPrescribed ? (npo ? 'Dietitian · NPO' : `Dietitian · ${n} meal slot${n === 1 ? '' : 's'}`) : 'Awaiting dietitian' }
    ];
    if (oral) raw.push({
      label: 'Nurse Confirmation', done: o.confirmation === 'Confirmed', declined: o.confirmation === 'Declined',
      sub: o.confirmation === 'Confirmed' ? 'Confirmed with patient' : o.confirmation === 'Declined' ? 'Declined by patient' : o.chartPrescribed ? 'Pending with nurse' : ''
    });
    const frozenSub = o.frozen ? 'Frozen by dietitian' : (o.chartPrescribed && (!oral || o.confirmation === 'Confirmed')) ? 'Awaiting dietitian to freeze' : '';
    if (npo) raw.push({ label: 'Instruction Sent', done: o.chartPrescribed, sub: o.chartPrescribed ? 'Sent to nurse' : '' });
    else raw.push({ label: 'Sent to Kitchen', done: o.frozen, sub: frozenSub });
    if (npo) raw.push({ label: 'NPO Acknowledged', done: o.npoAcknowledged, sub: o.npoAcknowledged ? 'By nurse' : '' });
    else {
      raw.push({ label: 'Food Delivered', done: anyDelivered, sub: o.frozen ? `${today.filter(m => m.delivered).length}/${n} today` : '' });
      raw.push({ label: 'Consumption Report', done: anyReported, sub: o.frozen ? `${today.filter(m => m.response).length}/${n} today` : '' });
    }
    let blocked = false;
    return raw.map(r => {
      let state: Step['state'];
      if (blocked) state = 'pending';
      else if (r.done) state = 'done';
      else if (r.declined) { state = 'declined'; blocked = true; }
      else { state = 'current'; blocked = true; }
      return { label: r.label, sub: r.sub, state };
    });
  });
}
