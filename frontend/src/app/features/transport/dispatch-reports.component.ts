import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { errMsg } from '../../core/auth.interceptor';
import { ConfirmService } from '../../core/confirm.service';
import { download, makePdf, makeXls } from '../../core/export';
import { WardReport } from '../logistics/production';
import { SlotTabsComponent } from '../logistics/slot-tabs.component';
import { WardReportComponent } from '../logistics/ward-report.component';
import { TransportBase } from './transport-base';

@Component({
  selector: 'app-dispatch-reports',
  imports: [FormsModule, SlotTabsComponent, WardReportComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div><h1 class="text-2xl font-bold text-slate-900">Dispatch Reports</h1><p class="text-sm text-slate-500 mt-0.5">{{ today }} · reports received from the kitchen, deliver them ward by ward</p></div>
      <div class="flex items-center gap-3">
        <button type="button" class="btn-outline" [disabled]="!isReceived()" (click)="pdf()">Download PDF</button>
        <button type="button" class="btn-outline" [disabled]="!isReceived()" (click)="xls()">Download Excel</button>
      </div>
    </div>
    <div class="card overflow-hidden">
      <app-slot-tabs [slots]="slots()" [(value)]="slot" [marks]="waitingMarks()" markTitle="Awaiting kitchen" />
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
        <div class="flex items-center gap-3 text-sm">
          @if (isReceived()) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">{{ isAcknowledged() ? 'Received' : 'Dispatched' }} {{ recvAt(slot()) ? time(recvAt(slot())!) : '' }}</span><span class="text-slate-500">{{ deliveredIn(slot()) }} of {{ slotWards().length }} wards delivered</span> }
          @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Awaiting kitchen</span> }
        </div>
        <button type="button" class="btn-primary" [disabled]="!isAcknowledged() || !pendingWards().length || busy()" [title]="isReceived() && !isAcknowledged() ? 'Acknowledge receipt first' : ''" (click)="confirmDeliver(pendingWards())">Mark all delivered ({{ pendingWards().length }})</button>
      </div>
      @if (isReceived()) {
        <div class="px-6 py-3 border-b border-slate-100 flex items-center justify-end gap-3 flex-wrap" [class]="isAcknowledged() ? '' : 'bg-amber-50/60'">
          @if (!isAcknowledged()) {
            <span class="chip bg-amber-50 text-amber-700 border-amber-200 mr-auto">Awaiting acknowledgement</span>
            <button type="button" class="btn-primary py-1.5 px-4" [disabled]="busy()" (click)="confirmAck()">Acknowledge receipt</button>
          }
          <button type="button" class="btn-outline py-1.5 px-4" [disabled]="busy()" (click)="openQuery()">Query</button>
        </div>
      }
      @if (error()) { <p class="px-6 py-2 text-sm text-red-600">{{ error() }}</p> }
      <app-ward-report [rows]="slotWards()" [showReceived]="true" [canDeliver]="true" [deliverDisabled]="!isAcknowledged()" deliverHint="Acknowledge receipt first" [busy]="busy()" [empty]="loaded() ? 'No dispatch report received for ' + slot() + ' yet.' : 'Loading…'" (deliver)="confirmDeliver([$event])" />
    </div>
    @if (toast()) { <p class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 w-fit">{{ toast() }}</p> }
  </div>

  @if (showQuery()) {
    <div class="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4" (click)="showQuery.set(false)">
      <form class="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 flex flex-col gap-4 fade-in" (click)="$event.stopPropagation()" (ngSubmit)="sendQuery()">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-bold text-slate-900">Raise a query to Kitchen</h2>
          <button type="button" class="text-slate-400 hover:text-slate-600 text-xl leading-none" (click)="showQuery.set(false)">×</button>
        </div>
        <div>
          <label class="label">Recipient</label>
          <input class="input bg-slate-50 text-slate-600" value="Kitchen" readonly />
        </div>
        <div>
          <label class="label">Query</label>
          <textarea class="input min-h-24" [(ngModel)]="queryText" name="queryText" placeholder="Write your message…" required></textarea>
        </div>
        @if (queryError()) { <p class="text-sm text-red-600">{{ queryError() }}</p> }
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-outline" (click)="showQuery.set(false)">Cancel</button>
          <button type="submit" class="btn-primary" [disabled]="busy() || !queryText.trim()">Send</button>
        </div>
      </form>
    </div>
  }`
})
export class DispatchReportsComponent extends TransportBase {
  private auth = inject(AuthService);
  private confirm = inject(ConfirmService);
  showQuery = signal(false);
  queryText = '';
  queryError = signal('');

  async confirmDeliver(ws: WardReport[]) {
    const n = ws.filter(w => w.dispatched.length > 0).length; if (!n) return;
    if (await this.confirm.ask({ title: n > 1 ? `Mark ${n} wards as delivered?` : 'Mark as delivered?', message: 'The ward nurses will be notified to confirm receipt.', confirmText: 'Mark delivered' })) this.deliverWards(ws);
  }
  async confirmAck() {
    if (await this.confirm.ask({ title: 'Acknowledge dispatch receipt?', message: `Confirm that the ${this.slot()} dispatch report has been physically checked and received from Kitchen.`, confirmText: 'Acknowledge receipt' })) this.acknowledgeSlot(this.slot());
  }
  openQuery() {
    this.queryError.set('');
    this.queryText = `${this.slot()} dispatch – `;
    this.showQuery.set(true);
  }
  async sendQuery() {
    const text = this.queryText.trim();
    if (!text) return;
    if (!(await this.confirm.ask({ title: 'Send query?', message: 'Send this query to Kitchen?', confirmText: 'Send' }))) return;
    this.busy.set(true); this.queryError.set('');
    this.api.createQuery({ patientId: null, wardId: null, toRole: 'Kitchen', text, subject: `${this.slot()} dispatch query` }).subscribe({
      next: () => { this.busy.set(false); this.showQuery.set(false); this.say('Query sent to Kitchen'); },
      error: e => { this.busy.set(false); this.queryError.set(errMsg(e)); }
    });
  }
  isReceived = computed(() => this.received(this.slot()));
  isAcknowledged = computed(() => this.acknowledged(this.slot()));
  pendingWards = computed(() => this.slotWards().filter(w => w.dispatched.length > 0));
  waitingMarks = computed(() => Object.fromEntries(this.slots().map(s => [s, this.hasMeals(s) && !this.received(s)])));

  private base = () => `dispatch-${this.slot().toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}`;
  private sub = () => `${new Date().toLocaleDateString('en-GB')} | Serving time ${this.mealTime(this.slot())} | Received ${this.recvAt(this.slot()) ? this.time(this.recvAt(this.slot())!) : '-'} | Transport: ${this.auth.user()?.fullName ?? ''}`;
  private items = (w: WardReport) => w.items.map(i => `${i.item} × ${this.fmt(i.qty)} ${i.unit}`).join('\n');
  private ids = (w: WardReport) => w.items.map(i => i.id).join('\n');

  pdf() {
    download(`${this.base()}.pdf`, makePdf(`Dispatch Report - ${this.slot()}`, this.sub(), ['Department', 'Ward', 'Food ID', 'Food items & quantity', 'Received by (sign)'],
      this.slotWards().map(w => [w.dept, w.ward, this.ids(w), this.items(w), '']), [14, 10, 12, 44, 20]), 'application/pdf');
  }
  xls() {
    download(`${this.base()}.xls`, makeXls(`Dispatch Report - ${this.slot()} - ${this.sub()}`, ['Department', 'Ward', 'Food ID', 'Food items & quantity', 'Action', 'Received by'],
      this.slotWards().map(w => [w.dept, w.ward, this.ids(w), this.items(w), w.deliveredAtUtc ? `Delivered ${this.time(w.deliveredAtUtc)}` : 'Not delivered', w.receivedAtUtc ? `${w.receivedBy ?? 'Ward nurse'} ${this.time(w.receivedAtUtc)}` : ''])), 'application/vnd.ms-excel');
  }
}
