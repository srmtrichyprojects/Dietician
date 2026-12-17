import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';
import { SensoryDay, SensoryMeal } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { dateTimeOf } from '../../core/util';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';

/**
 * Sensory check, shared by two portals.
 * Dietitian: pick a meal, write an observation for every food (until the day ends) and save.
 * Kitchen: shows the meals it requested a sensory check for, with the dietitian's observations (read only).
 */
@Component({
  selector: 'app-sensory',
  imports: [FormsModule, SlotTabsComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Sensory</h1>
        <p class="text-sm text-slate-500 mt-0.5">{{ isKitchen() ? 'Prepared meals with the dietitian’s observations' : 'Record your sensory observation for every food of a meal before the day ends' }}</p>
      </div>
      <label class="flex flex-col gap-1"><span class="text-xs font-semibold text-slate-400">Date</span>
        <input class="input" type="date" name="date" [ngModel]="date()" (ngModelChange)="date.set($event); load()" /></label>
    </div>

    <div class="card overflow-hidden">
      @if (meals().length > 0) {
        <app-slot-tabs [slots]="slots()" [(value)]="slot" [marks]="marks()" markTitle="Kitchen prepared – awaiting sensory approval" />
        @if (cur(); as m) {
          <div class="px-6 py-4 flex items-center justify-between gap-3 flex-wrap border-b border-slate-100">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-slate-800">{{ m.slot }}</span>
              @if (isKitchen()) {
                @if (m.approved) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Sensory approved</span> }
                @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Awaiting sensory approval</span> }
              } @else if (!m.kitchenPrepared) {
                <span class="chip bg-slate-100 text-slate-600 border-slate-200">Kitchen not prepared yet</span>
              } @else {
                @if (m.approved) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Approved</span> }
                @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Sensory requested - awaiting your approval</span> }
                @if (!day()?.editable) { <span class="chip bg-slate-100 text-slate-500 border-slate-200">Locked – the day has ended</span> }
                @if (day()?.editable) { <span class="text-xs text-slate-400">You can add or change observations until 11:59 PM today</span> }
              }
            </div>
            @if (!isKitchen() && m.kitchenPrepared && day()?.editable) {
              <div class="flex items-center gap-2">
                <button type="button" class="btn-outline" [disabled]="busy()" (click)="save(m)">Save</button>
                <button type="button" class="btn-primary" [disabled]="busy() || m.approved"
                  (click)="approve(m)">{{ m.approved ? 'Approved' : 'Approve' }}</button>
              </div>
            }
          </div>
          @if (error()) { <p class="px-6 py-2 text-sm text-red-600">{{ error() }}</p> }
          @if (notice()) { <p class="px-6 py-2 text-sm text-emerald-700">{{ notice() }}</p> }
          @if (!isKitchen() && !m.kitchenPrepared) {
            <p class="px-6 py-12 text-center text-sm text-slate-400">The Kitchen has not marked this meal as prepared yet. Food items will appear here once it is prepared.</p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead><tr class="bg-slate-50 border-b border-slate-200">
                  <th class="th w-16">S.NO</th><th class="th">Food ID</th><th class="th">Name</th><th class="th">Observation</th>
                </tr></thead>
                <tbody class="divide-y divide-slate-100">
                  @for (f of m.foods; track f.sNo) {
                    <tr class="align-top">
                      <td class="px-4 py-3.5 text-sm text-slate-600">{{ f.sNo }}</td>
                      <td class="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{{ f.foodCode }}</td>
                      <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ f.foodName }}</td>
                      <td class="px-4 py-3 min-w-[260px]">
                        @if (!isKitchen() && day()?.editable) {
                          <textarea class="input w-full" rows="2" maxlength="1000" [name]="'o' + f.sNo" [(ngModel)]="f.observation" (ngModelChange)="dirty.add(m.slotKey)" placeholder="Taste, smell, texture, appearance…"></textarea>
                        } @else {
                          <span class="text-sm text-slate-700 whitespace-pre-line">{{ f.observation || '-' }}</span>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="py-10 text-center text-sm text-slate-400">No food items for this meal.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      } @else {
        <p class="px-5 py-12 text-center text-sm text-slate-400">{{ !loaded() ? 'Loading…' : isKitchen() ? 'No prepared meals for sensory check on this date.' : 'No meals for this date.' }}</p>
      }
    </div>
  </div>`
})
export class SensoryComponent {
  private api = inject(ApiService);
  private poll = inject(PollService);
  private auth = inject(AuthService);

  isKitchen = computed(() => this.auth.user()?.role === 'Kitchen');
  date = signal('');
  data = signal<SensoryDay | null>(null);
  loaded = signal(false);
  slot = signal('');
  busy = signal(false); error = signal(''); notice = signal('');
  stamp = dateTimeOf;

  day = computed(() => this.data());
  meals = computed<SensoryMeal[]>(() => this.data()?.meals ?? []);
  slots = computed(() => this.meals().map(m => m.slot));
  marks = computed(() => Object.fromEntries(this.meals().map(m => [m.slot, m.kitchenPrepared && !m.approved && !this.isKitchen()])));
  cur = computed(() => this.meals().find(m => m.slot === this.slot()) ?? this.meals()[0] ?? null);

  constructor() {
    effect(() => { this.poll.tick(); untracked(() => this.load()); });
  }

  load() {
    this.api.sensory(this.date() || undefined).subscribe({
      next: d => {
        // keep what the dietitian is typing when the list refreshes in the background
        const prev = this.data();
        if (prev && prev.date === d.date && this.hasEdits(prev)) { this.loaded.set(true); return; }
        this.data.set(d); this.loaded.set(true); this.dirty.clear();
        if (!this.date()) this.date.set(d.date);
        if (!d.meals.some(m => m.slot === this.slot())) this.slot.set(d.meals[0]?.slot ?? '');
      },
      error: e => { this.loaded.set(true); this.error.set(errMsg(e)); }
    });
  }
  /** meals with unsaved typing - background refreshes must not overwrite them */
  dirty = new Set<string>();
  private hasEdits(d: SensoryDay) { return !this.isKitchen() && d.editable && this.dirty.size > 0; }

  save(m: SensoryMeal) {
    this.busy.set(true); this.error.set(''); this.notice.set('');
    this.api.saveSensory(m.slotKey, m.foods.map(f => ({ foodCode: f.foodCode, foodName: f.foodName, observation: f.observation }))).subscribe({
      next: () => { this.busy.set(false); this.notice.set(`${m.slot} observations saved.`); this.dirty.delete(m.slotKey); this.load(); this.poll.refreshNow(); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  approve(m: SensoryMeal) {
    if (!m.kitchenPrepared || m.approved) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    this.api.approveSensory(m.slotKey).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(`${m.slot} sensory approved.`);
        this.data.update(d => d ? { ...d, meals: d.meals.map(x => x.slotKey === m.slotKey ? { ...x, approved: true } : x) } : d);
        this.load();
        this.poll.refreshNow();
      },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }
}
