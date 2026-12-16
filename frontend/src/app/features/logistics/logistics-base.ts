import { computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { ProductionLine } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { MEAL_TIMES, fmtQty } from '../../core/export';
import { todayLong, timeOf } from '../../core/util';
import { forSlot, mealsOf, stageAtLeast, wardReports } from './production';

/** Shared state of the Kitchen / Transport pages: today's food lines (polled every ~15 s) grouped by meal time. */
export abstract class LogisticsBase {
  protected api = inject(ApiService);
  protected poll = inject(PollService);

  today = todayLong(); time = timeOf; fmt = fmtQty; mealTime = (s: string) => MEAL_TIMES[s] ?? '';
  lines = signal<ProductionLine[]>([]);
  slots = signal<string[]>(['Early Morning', 'Breakfast', 'Mid-Morning', 'Lunch', 'Evening Snack', 'Dinner', 'Bedtime']);
  slot = signal('Breakfast');
  loaded = signal(false);
  busy = signal(false);
  error = signal('');
  toast = signal('');

  slotLines = computed(() => forSlot(this.lines(), this.slot()));
  slotMeals = computed(() => mealsOf(this.slotLines()));
  wards = computed(() => wardReports(this.slotLines()));

  constructor() {
    this.api.lookups().subscribe(l => this.slots.set(l.slots));
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  load() {
    this.api.production().subscribe({
      next: l => { this.lines.set(l); this.error.set(''); this.loaded.set(true); },
      error: e => { this.error.set(errMsg(e, 'Could not load meal data.')); this.loaded.set(true); }
    });
  }

  /** all meals of a slot, with their stage */
  mealsFor = (slot: string) => mealsOf(forSlot(this.lines(), slot));
  hasMeals = (slot: string) => this.mealsFor(slot).length > 0;
  prepared = (slot: string) => { const m = this.mealsFor(slot); return m.length > 0 && m.every(x => stageAtLeast(x, 'Prepared')); };
  dispatched = (slot: string) => { const m = this.mealsFor(slot); return m.length > 0 && m.every(x => stageAtLeast(x, 'Dispatched')); };
  dispatchedLines = (slot: string) => forSlot(this.lines(), slot).filter(l => stageAtLeast(l, 'Dispatched'));
  reportIds = (slot: string) => [...new Set(this.dispatchedLines(slot).map(l => l.dispatchReportId).filter((id): id is number => id != null))];
  acknowledged = (slot: string) => { const d = this.dispatchedLines(slot); return d.length > 0 && d.every(l => l.dispatchAcknowledged); };
  ackByName = (slot: string) => this.dispatchedLines(slot).map(l => l.acknowledgedByName).find((x): x is string => !!x) ?? null;
  ackAt = (slot: string) => this.dispatchedLines(slot).map(l => l.acknowledgedAtUtc).filter((x): x is string => !!x).sort()[0] ?? null;
  firstTime = (slot: string, f: 'preparedAtUtc' | 'dispatchedAtUtc') => this.mealsFor(slot).map(x => x[f]).filter((x): x is string => !!x).sort()[0] ?? null;

  protected say(t: string) { this.toast.set(t); setTimeout(() => this.toast.set(''), 3000); }
}
