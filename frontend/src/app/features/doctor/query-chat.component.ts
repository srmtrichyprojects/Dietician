import { ConfirmService } from '../../core/confirm.service';
import { NavService } from '../../core/nav.service';
import { Component, ElementRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errMsg } from '../../core/auth.interceptor';
import { QueryDetail } from '../../core/models';
import { PollService } from '../../core/poll.service';
import { dateTimeOf } from '../../core/util';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-query-chat',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="flex flex-col h-full max-h-[calc(100vh-10rem)]">
    <button type="button" (click)="nav.back(base() + '/queries')" class="flex items-center gap-1.5 text-sm text-emerald-700 hover:text-emerald-800 font-medium mb-4 w-fit">
      <app-icon name="back" size="w-4 h-4" /> Back
    </button>

    @if (detail(); as d) {
      <div class="card flex flex-col flex-1 overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 flex-wrap">
          <div class="flex-1 min-w-0">
            <span class="font-semibold text-slate-900">{{ d.query.patientName }}</span>
            @if (d.query.subject) { <p class="text-sm text-slate-700 mt-0.5"><span class="font-medium text-slate-500">Subject:</span> {{ d.query.subject }}</p> }
            <p class="text-xs text-slate-400 mt-0.5">{{ d.query.uhid ? d.query.uhid + ' · ' : '' }}{{ d.query.ipNo ? d.query.ipNo + ' · ' : '' }}{{ d.query.ward ? d.query.department + ' · ' + d.query.ward : '' }}</p>
            <p class="text-xs text-slate-500 mt-1">
              <span class="font-medium text-slate-600">From:</span> {{ d.query.fromRole }} - {{ d.query.fromPersonName }}
              <span class="mx-1.5 text-slate-300">|</span>
              <span class="font-medium text-slate-600">To:</span> {{ d.query.toRole }} - {{ d.query.toPersonName }}
            </p>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="chip" [class]="d.query.status === 'Resolved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">
              {{ d.query.status }}
            </span>
            @if (d.query.status === 'Pending' && d.query.canResolve) {
              <button type="button" [disabled]="resolving()" (click)="resolve()"
                class="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold px-3.5 py-1.5 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 transition-colors disabled:opacity-60">
                Mark as resolved
              </button>
            }
          </div>
        </div>

        <div class="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-3">
          @for (m of d.messages; track m.id) {
            <div class="flex" [class]="m.mine ? 'justify-end' : 'justify-start'">
              <div class="max-w-sm rounded-2xl px-4 py-3 text-sm leading-relaxed"
                   [class]="m.mine ? 'bg-emerald-600 text-white rounded-br-sm' : 'bg-slate-100 text-slate-800 rounded-bl-sm'">
                <p class="whitespace-pre-line">{{ m.text }}</p>
                <p class="text-xs mt-1" [class]="m.mine ? 'text-emerald-100' : 'text-slate-400'">{{ m.mine ? 'You' : m.senderName + ' (' + m.senderRole + ')' }} · {{ stamp(m.sentAtUtc) }}</p>
              </div>
            </div>
          }
          @if (d.query.status === 'Resolved') {
            <div class="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 text-center">
              Resolved by {{ d.query.resolvedByName || 'Staff' }}@if (d.query.resolvedAtUtc) { - {{ stamp(d.query.resolvedAtUtc) }} }
            </div>
          }
        </div>

        <form class="px-5 py-4 border-t border-slate-100 flex gap-3 items-end" (ngSubmit)="send()">
          <textarea #replyBox class="input flex-1 resize-none disabled:bg-slate-50 disabled:text-slate-400" rows="2" name="reply"
            [(ngModel)]="reply" (keydown.enter)="onEnter($event)"
            [disabled]="d.query.status === 'Resolved' || sending()"
            [placeholder]="d.query.status === 'Resolved' ? 'This query is resolved.' : 'Type your response…'"></textarea>
          <button type="submit" class="btn-primary" [disabled]="d.query.status === 'Resolved' || sending() || !reply.trim()">Send</button>
        </form>
        @if (error()) { <p class="px-5 pb-3 text-sm text-red-600">{{ error() }}</p> }
      </div>
    } @else {
      <p class="text-sm text-slate-400">{{ loadError() || 'Loading…' }}</p>
    }
  </div>`
})
export class QueryChatComponent {
  nav = inject(NavService);
  private confirm = inject(ConfirmService);
  private api = inject(ApiService);
  private poll = inject(PollService);

  id = input.required<string>();
  focus = input<string>();
  base = input('/doctor');
  stamp = dateTimeOf;
  detail = signal<QueryDetail | null>(null);
  loadError = signal('');
  reply = '';
  sending = signal(false);
  resolving = signal(false);
  error = signal('');
  private replyBox = viewChild<ElementRef<HTMLTextAreaElement>>('replyBox');
  private didAutoFocus = false;

  constructor() {
    // new messages appear by themselves (poll every ~15 s)
    effect(() => { this.id(); this.didAutoFocus = false; this.poll.tick(); untracked(() => this.load()); });
    effect(() => {
      const d = this.detail();
      const box = this.replyBox();
      if (this.focus() === '1' && !this.didAutoFocus && d?.query.status === 'Pending' && box) {
        this.didAutoFocus = true;
        setTimeout(() => box.nativeElement.focus());
      }
    });
  }

  private load() {
    this.api.query(Number(this.id())).subscribe({ next: d => this.detail.set(d), error: e => this.loadError.set(errMsg(e, 'Query not found.')) });
  }

  onEnter(ev: Event) {
    const ke = ev as KeyboardEvent;
    if (ke.shiftKey) return;
    ke.preventDefault();
    this.send();
  }

  send() {
    const d = this.detail();
    if (!d || d.query.status === 'Resolved' || this.sending()) return;
    const t = this.reply.trim();
    if (!t) return;
    this.sending.set(true); this.error.set('');
    this.api.replyQuery(Number(this.id()), t).subscribe({
      next: res => { this.detail.set(res); this.reply = ''; this.sending.set(false); this.poll.refreshNow(); },
      error: e => { this.sending.set(false); this.error.set(errMsg(e)); }
    });
  }

  async resolve() {
    const d = this.detail();
    if (!d || d.query.status === 'Resolved' || this.resolving()) return;
    const ok = await this.confirm.ask({
      title: 'Mark this query as resolved?',
      message: 'You will not be able to reply after this.',
      confirmText: 'Yes, resolve'
    });
    if (!ok) return;
    this.resolving.set(true); this.error.set('');
    this.api.resolveQuery(d.query.id).subscribe({
      next: res => { this.detail.set(res); this.resolving.set(false); this.poll.refreshNow(); },
      error: e => { this.resolving.set(false); this.error.set(errMsg(e)); }
    });
  }
}
