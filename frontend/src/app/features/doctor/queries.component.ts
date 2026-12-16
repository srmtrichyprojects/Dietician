import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { PatientRef, QueryItem, Role, Ward } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { AuthService } from '../../core/auth.service';
import { formKind, recipientsOf, tabsOf } from '../../core/query-rules';
import { dateTimeOf } from '../../core/util';
import { PatientPickerComponent } from '../../shared/patient-picker.component';
import { SendToComponent } from '../../shared/send-to.component';

const TEAM_NAMES: Record<string, string> = {
  Doctor: 'Doctor Team',
  Dietitian: 'Dietitian Team',
  Nurse: 'Ward Nurses',
  Kitchen: 'Kitchen Team',
  Transport: 'Transport Team'
};

/** Queries page shared by every portal (Doctor, Dietitian, Nurse, Kitchen, Transport). One tab per role this user chats with; one row (chat) per patient. */
@Component({
  selector: 'app-queries',
  imports: [FormsModule, PatientPickerComponent, SendToComponent],
  template: `
  <div class="flex flex-col gap-6">
    <div class="flex items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Queries</h1>
        <p class="text-sm text-slate-500 mt-0.5">One chat per patient. Pending queries are on top; resolved ones move to the bottom</p>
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

    <div class="hidden md:block card overflow-x-auto overflow-y-hidden">
      <table class="w-full">
        <thead><tr class="bg-slate-50 border-b border-slate-200">
          <th class="th">UHID/Name</th><th class="th">IP No</th><th class="th">Department / Ward</th><th class="th">Subject</th><th class="th">Last message by</th><th class="th">Time</th><th class="th">Status</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100">
          @for (q of rows(); track q.id) {
            <tr (click)="open(q)" class="hover:bg-slate-50 transition-colors cursor-pointer align-top">
              <td class="px-4 py-3.5 whitespace-nowrap"><p class="text-sm font-semibold text-slate-800">{{ q.patientName }}</p>@if (q.uhid) { <p class="text-xs text-slate-400 font-mono">{{ q.uhid }}</p> }</td>
              <td class="px-4 py-3.5 text-xs font-mono text-emerald-700 font-semibold whitespace-nowrap">{{ q.ipNo || '—' }}</td>
              <td class="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{{ q.ward ? q.department + ' · ' + q.ward : '—' }}</td>
              <td class="px-4 py-3.5 max-w-xs"><p class="text-sm font-medium text-slate-700 leading-relaxed line-clamp-2">{{ subjectOf(q) }}</p>@if (q.messages > 2) { <p class="text-[11px] text-slate-400 mt-0.5">{{ q.messages }} messages</p> }</td>
              <td class="px-4 py-3.5 text-sm text-slate-700 whitespace-nowrap">{{ q.lastFromName }}</td>
              <td class="px-4 py-3.5 text-xs text-slate-400 whitespace-nowrap">{{ when(q.lastAtUtc) }}</td>
              <td class="px-4 py-3.5 whitespace-nowrap">
                @if (q.status === 'Resolved') {
                  <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Resolved</span>
                } @else {
                  @if (q.awaitingMe) {
                    <button type="button" class="btn-primary py-1 px-3 text-xs" (click)="$event.stopPropagation(); respond(q)">Respond</button>
                  } @else {
                    <span class="chip bg-amber-50 text-amber-700 border-amber-200">Pending</span>
                  }
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="px-5 py-12 text-center text-sm text-slate-400">No {{ tab().toLowerCase() }} queries</td></tr>
          }
        </tbody>
      </table>
    </div>

    <div class="md:hidden card divide-y divide-slate-100">
      @for (q of rows(); track q.id) {
        <div (click)="open(q)" class="p-4 flex flex-col gap-2 cursor-pointer hover:bg-slate-50 transition-colors">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-sm font-semibold text-slate-800">{{ q.patientName }}</p>
              @if (q.uhid || q.ipNo) {
                <p class="text-xs font-mono text-slate-500">{{ q.uhid }}{{ q.uhid && q.ipNo ? ' · ' : '' }}{{ q.ipNo }}</p>
              }
            </div>
            @if (q.status === 'Resolved') {
              <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Resolved</span>
            } @else {
              @if (q.awaitingMe) {
                <button type="button" class="btn-primary py-1 px-3 text-xs" (click)="$event.stopPropagation(); respond(q)">Respond</button>
              } @else {
                <span class="chip bg-amber-50 text-amber-700 border-amber-200">Pending</span>
              }
            }
          </div>
          @if (q.ward) { <p class="text-xs text-slate-500">{{ q.department }} · {{ q.ward }}</p> }
          <p class="text-sm font-medium text-slate-700 line-clamp-2">{{ subjectOf(q) }}</p>
          <p class="text-xs text-slate-400">{{ q.lastFromName }} · {{ when(q.lastAtUtc) }}</p>
        </div>
      } @empty {
        <div class="px-5 py-12 text-center text-sm text-slate-400">No {{ tab().toLowerCase() }} queries</div>
      }
    </div>
  </div>

  @if (newOpen()) {
    <div class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-lg flex flex-col gap-4 fade-in">
        <h4 class="font-semibold text-slate-800">{{ kind() === 'patient' ? 'Raise a query' : 'Raise a query to ' + tab() }}</h4>
        <div class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-600 flex flex-col gap-1">
          <div><span class="font-semibold text-slate-500">From:</span> {{ role() }} - {{ auth.user()?.fullName }}</div>
          @if (kind() !== 'patient') {
            <div><span class="font-semibold text-slate-500">To:</span> {{ recipientDisplay(tab()) }}</div>
          } @else if (selectedPatient()) {
            <div><span class="font-semibold text-slate-500">To:</span> {{ patientToSummary() }}</div>
          }
        </div>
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
          <span class="text-xs font-semibold text-slate-500">Subject</span>
          <input class="input" name="subject" maxlength="100" [(ngModel)]="subject" placeholder="Short subject (shown in the table)" />
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-xs font-semibold text-slate-500">Subject</span>
          <input class="input" name="subject" maxlength="100" [(ngModel)]="subject" placeholder="Short subject (shown in the table)" />
        </label>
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
            <app-send-to [self]="role()" [roles]="patientRecipients()" [labels]="recipientLabels()" [disabled]="!canSend() || sending()" (send)="send($event)" />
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
  auth = inject(AuthService);

  /** Shared by all portals: set through the route's `data`. */
  role = input<Role>('Doctor');
  base = input('/doctor');

  tabs = computed(() => tabsOf(this.role()));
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
  subject = '';
  sending = signal(false);
  error = signal('');

  selectedPatient = computed(() => this.refs().find(p => p.id === this.patientId()) ?? null);

  recipientDisplay(to: Role): string {
    const p = this.selectedPatient();
    let person = TEAM_NAMES[to] ?? to;
    if (p) {
      if (to === 'Doctor' && p.doctorName) person = p.doctorName;
      else if (to === 'Dietitian' && p.dietitianName) person = p.dietitianName;
      else if (to === 'Nurse' && p.nurseName) person = p.nurseName;
    }
    return `${to} - ${person}`;
  }

  recipientLabels = computed(() => {
    const map: Record<string, string> = {};
    for (const r of this.patientRecipients()) map[r] = this.recipientDisplay(r);
    return map;
  });

  patientToSummary = computed(() => this.patientRecipients().map(r => this.recipientDisplay(r)).join(' · '));

  /** a nurse can only pick her own wards; transport can pick any */
  wardsOfDept = computed(() => this.wards().filter(w => w.department === this.dept()));
  /** pending threads on top (awaiting me first), resolved ones below */
  rows = computed(() => {
    const list = this.all().filter(q => q.peerRole === this.tab());
    return [...list.filter(q => q.status === 'Pending'), ...list.filter(q => q.status !== 'Pending')];
  });
  pendingOf = (t: Role) => this.all().filter(q => q.peerRole === t && q.awaitingMe).length;
  subjectOf = (q: QueryItem) => (q.subject && q.subject.trim()) || (q.text.length > 60 ? q.text.slice(0, 57) + '...' : q.text);
  canSend = () => !!this.subject.trim() && !!this.text.trim() && (this.kind() === 'text' || (this.kind() === 'ward' ? !!this.wardId() : !!this.patientId()));

  constructor() {
    effect(() => { const first = this.tabs()[0]; untracked(() => this.tab.set(first)); });
    effect(() => { this.poll.tick(); untracked(() => this.api.queries().subscribe(q => this.all.set(q))); });
  }

  open(q: QueryItem) { void this.router.navigate([this.base() + '/queries', q.id]); }
  respond(q: QueryItem) { void this.router.navigate([this.base() + '/queries', q.id], { queryParams: { focus: '1' } }); }

  openNew() {
    this.text = ''; this.subject = ''; this.error.set(''); this.patientId.set(null); this.dept.set(''); this.wardId.set(null); this.newOpen.set(true);
    if (this.kind() === 'ward') {
      if (this.wards().length === 0) this.api.lookups().subscribe(l => {
        const mine = this.role() === 'Nurse' ? (this.auth.user()?.wards ?? []).map(w => w.id) : null;
        const ws = mine && mine.length ? l.wards.filter(w => mine.includes(w.id)) : l.wards;
        this.wards.set(ws); this.departments.set([...new Set(ws.map(w => w.department))]);
      });
    } else if (this.kind() === 'patient' && this.refs().length === 0) this.api.patientRefs().subscribe(r => this.refs.set(r));
  }

  send(to: Role) {
    if (!this.canSend() || this.sending()) return;
    const k = this.kind();
    this.sending.set(true); this.error.set('');
    this.api.createQuery({ patientId: k === 'patient' ? this.patientId() : null, wardId: k === 'ward' ? this.wardId() : null, toRole: to, text: this.text, subject: this.subject.trim() }).subscribe({
      next: () => { this.sending.set(false); this.newOpen.set(false); this.tab.set(to); this.poll.refreshNow(); this.api.queries().subscribe(q => this.all.set(q)); },
      error: e => { this.sending.set(false); this.error.set(errMsg(e)); }
    });
  }
}
