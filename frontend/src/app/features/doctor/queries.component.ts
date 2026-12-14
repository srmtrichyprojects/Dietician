import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { ConfirmService } from '../../core/confirm.service';
import { PatientRef, QueryItem, Role, Ward } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { AuthService } from '../../core/auth.service';
import { formKind, recipientsOf, tabsOf } from '../../core/query-rules';
import { dateTimeOf } from '../../core/util';
import { PatientPickerComponent } from '../../shared/patient-picker.component';
import { SendToComponent } from '../../shared/send-to.component';

/** Queries page shared by every portal (Doctor, Dietitian, Nurse, Kitchen, Transport). One tab per role this user chats with; one row (chat) per patient. */
@Component({
  selector: 'app-queries',
  imports: [FormsModule, PatientPickerComponent, SendToComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Queries</h1>
        <p class="text-sm text-slate-500 mt-0.5">One chat per patient. Open queries are on top; answered ones move to the bottom</p>
      </div>
      <button type="button" class="btn-primary" (click)="openNew()">Raise query</button>
    </div>

    <div class="flex items-center gap-1 border-b border-slate-200 -mb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      @for (t of tabs(); track t) {
        <button type="button" (click)="tab.set(t)" class="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap"
          [class]="tab() === t ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'">
          {{ t }} Queries
          <span class="text-xs font-semibold px-1.5 py-0.5 rounded-full" [class]="pendingOf(t) > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'">{{ pendingOf(t) }}</span>
        </button>
      }
    </div>

    <div class="card overflow-x-auto overflow-y-hidden">
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department / Ward</th><th class="th">Query</th><th class="th">Last message by</th><th class="th">Time</th><th class="th">Status</th><th class="th">Response</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (q of rows(); track q.id) {
            <tr class="hover:bg-slate-50 transition-colors">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ q.patientName }}</p>@if (q.uhid) { <p class="text-xs text-slate-400 font-mono">{{ q.uhid }}</p> }</td>
              <td class="px-4 py-3.5 text-xs font-mono text-emerald-700 font-semibold whitespace-nowrap">{{ q.ipNo || '—' }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ q.ward ? q.department + ' · ' + q.ward : '—' }}</td>
              <td class="px-4 py-3.5 max-w-xs"><p class="text-sm text-slate-700 leading-relaxed line-clamp-2">{{ q.text }}</p>@if (q.messages > 2) { <p class="text-[11px] text-slate-400 mt-0.5">{{ q.messages }} messages</p> }</td>
              <td class="px-4 py-3.5 text-sm text-slate-700 whitespace-nowrap">{{ q.lastFromName }}</td>
              <td class="px-4 py-3.5 text-xs text-slate-400 whitespace-nowrap">{{ when(q.lastAtUtc) }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap"><span class="chip" [class]="q.status === 'Answered' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ statusOf(q) }}</span></td>
              <td class="px-4 py-3.5 whitespace-nowrap"><button type="button" [class]="q.awaitingMe ? 'btn-primary py-1.5 px-4' : 'btn-outline py-1.5 px-4'" (click)="open(q)">{{ q.awaitingMe ? 'Respond' : 'View' }}</button></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="px-5 py-12 text-center text-sm text-slate-400">No {{ tab().toLowerCase() }} queries</td></tr>
          }
        </tbody>
      </table>
    </div>
  </div>

  @if (newOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-lg flex flex-col gap-4 fade-in">
        <h4 class="font-semibold text-slate-800">{{ kind() === 'patient' ? 'Raise a query' : 'Raise a query to ' + tab() }}</h4>
        @if (kind() === 'patient') {
          <app-patient-picker [patients]="refs()" [(selected)]="patientId" />
        } @else if (kind() === 'ward') {
          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Department</span>
              <select class="input" name="dept" [ngModel]="dept()" (ngModelChange)="dept.set($event); wardId.set(null)">
                <option value="">Select department</option>
                @for (d of departments(); track d) { <option [value]="d">{{ d }}</option> }
              </select></label>
            <label class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">Ward</span>
              <select class="input" name="ward" [disabled]="!dept()" [ngModel]="wardId()" (ngModelChange)="wardId.set($event)">
                <option [ngValue]="null">Select ward</option>
                @for (w of wardsOfDept(); track w.id) { <option [ngValue]="w.id">{{ w.name }}</option> }
              </select></label>
          </div>
        }
        <label class="flex flex-col gap-1.5">
          <span class="text-xs font-semibold text-slate-500">Query</span>
          <textarea class="input resize-none" rows="4" name="text" [(ngModel)]="text" placeholder="Write your query…"></textarea>
        </label>
        @if (error()) { <p class="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{{ error() }}</p> }
        <div class="flex items-center justify-between gap-3">
          <button type="button" class="btn-outline" (click)="newOpen.set(false)">Cancel</button>
          @if (kind() !== 'patient') {
            <button type="button" class="btn-primary" [disabled]="!canSend() || sending()" (click)="send(tab())">Send</button>
          } @else {
            <app-send-to [self]="role()" [roles]="patientRecipients()" [disabled]="!canSend() || sending()" (send)="send($event)" />
          }
        </div>
      </div>
    </div>
  }`
})
export class QueriesComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private poll = inject(PollService);
  private confirm = inject(ConfirmService);

  /** Shared by all portals: set through the route's `data`. */
  role = input<Role>('Doctor');
  base = input('/doctor');

  tabs = computed(() => tabsOf(this.role()));
  private auth = inject(AuthService);
  /** form for the open tab: patient (UHID / name), ward (department + ward) or text only */
  kind = computed(() => formKind(this.role(), this.tab()));
  patientRecipients = computed(() => recipientsOf(this.role()).filter(r => formKind(this.role(), r) === 'patient'));
  when = dateTimeOf;
  tab = signal<Role>('Dietitian');
  all = signal<QueryItem[]>([]);
  refs = signal<PatientRef[]>([]);
  wards = signal<Ward[]>([]);
  departments = signal<string[]>([]);

  newOpen = signal(false);
  patientId = signal<number | null>(null);
  dept = signal('');
  wardId = signal<number | null>(null);
  text = '';
  sending = signal(false);
  error = signal('');

  /** a nurse can only pick her own wards; transport can pick any */
  wardsOfDept = computed(() => this.wards().filter(w => w.department === this.dept()));
  /** open (pending) threads on top, answered ones below — newest first inside each group */
  rows = computed(() => {
    const list = this.all().filter(q => q.peerRole === this.tab());
    return [...list.filter(q => q.status === 'Pending'), ...list.filter(q => q.status !== 'Pending')];
  });
  pendingOf = (t: Role) => this.all().filter(q => q.peerRole === t && q.awaitingMe).length;
  statusOf = (q: QueryItem) => q.status === 'Answered' ? 'Replied' : q.awaitingMe ? 'Awaiting your reply' : 'Awaiting reply';
  canSend = () => !!this.text.trim() && (this.kind() === 'text' || (this.kind() === 'ward' ? !!this.wardId() : !!this.patientId()));

  constructor() {
    effect(() => { const first = this.tabs()[0]; untracked(() => this.tab.set(first)); });
    effect(() => { this.poll.tick(); untracked(() => this.api.queries().subscribe(q => this.all.set(q))); });
  }

  open(q: QueryItem) { void this.router.navigate([this.base() + '/queries', q.id]); }

  openNew() {
    this.text = ''; this.error.set(''); this.patientId.set(null); this.dept.set(''); this.wardId.set(null); this.newOpen.set(true);
    if (this.kind() === 'ward') {
      if (this.wards().length === 0) this.api.lookups().subscribe(l => {
        const mine = this.role() === 'Nurse' ? (this.auth.user()?.wards ?? []).map(w => w.id) : null;
        const ws = mine && mine.length ? l.wards.filter(w => mine.includes(w.id)) : l.wards;
        this.wards.set(ws); this.departments.set([...new Set(ws.map(w => w.department))]);
      });
    } else if (this.kind() === 'patient' && this.refs().length === 0) this.api.patientRefs().subscribe(r => this.refs.set(r));
  }

  async send(to: Role) {
    if (!this.canSend()) return;
    const k = this.kind();
    const msg = k === 'ward' ? (to === 'Nurse' ? 'This query will go to the nurses of the selected ward.' : 'This query will go to the transport team.')
      : k === 'text' ? `This query will go to the ${to} team.` : `This query will go to the ${to} responsible for this patient.`;
    if (!(await this.confirm.ask({ title: 'Send query?', message: msg, confirmText: 'Send' }))) return;
    this.sending.set(true); this.error.set('');
    this.api.createQuery({ patientId: k === 'patient' ? this.patientId() : null, wardId: k === 'ward' ? this.wardId() : null, toRole: to, text: this.text }).subscribe({
      next: () => { this.sending.set(false); this.newOpen.set(false); this.tab.set(to); this.poll.refreshNow(); this.api.queries().subscribe(q => this.all.set(q)); },
      error: e => { this.sending.set(false); this.error.set(errMsg(e)); }
    });
  }
}
