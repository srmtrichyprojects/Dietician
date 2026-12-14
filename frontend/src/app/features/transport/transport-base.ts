import { computed } from '@angular/core';
import { forkJoin } from 'rxjs';
import { errMsg } from '../../core/auth.interceptor';
import { LogisticsBase } from '../logistics/logistics-base';
import { WardReport, forSlot, stageAtLeast, wardReports } from '../logistics/production';

/** Transport only sees meals the kitchen has already dispatched. */
export abstract class TransportBase extends LogisticsBase {
  /** dispatch report (one slot) as received from the kitchen */
  reportOf = (slot: string) => wardReports(forSlot(this.lines(), slot).filter(l => stageAtLeast(l, 'Dispatched')));
  received = (slot: string) => this.reportOf(slot).length > 0;
  recvAt = (slot: string) => forSlot(this.lines(), slot).map(l => l.dispatchedAtUtc).filter((x): x is string => !!x).sort()[0] ?? null;
  deliveredIn = (slot: string) => this.reportOf(slot).filter(w => !!w.deliveredAtUtc).length;

  receivedSlots = computed(() => this.slots().filter(s => this.received(s)));
  slotWards = computed(() => this.reportOf(this.slot()));
  noReceived = computed(() => Object.fromEntries(this.slots().map(s => [s, false])));

  deliverWards(ws: WardReport[]) {
    const calls = ws.filter(w => w.dispatched.length > 0).map(w => this.api.deliver(w.dispatched));
    if (calls.length === 0) return;
    this.busy.set(true); this.error.set('');
    forkJoin(calls).subscribe({
      next: () => { this.busy.set(false); this.say('Marked as delivered — the ward nurses are notified'); this.load(); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }

  acknowledgeSlot(slot: string) {
    const ids = this.reportIds(slot);
    if (ids.length === 0) return;
    this.busy.set(true); this.error.set('');
    this.api.acknowledgeDispatch(ids).subscribe({
      next: () => { this.busy.set(false); this.say('Receipt acknowledged — Kitchen has been notified'); this.load(); },
      error: e => { this.busy.set(false); this.error.set(errMsg(e)); }
    });
  }
}
