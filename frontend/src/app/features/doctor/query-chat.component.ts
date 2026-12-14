import { ConfirmService } from '../../core/confirm.service';
import { NavService } from '../../core/nav.service';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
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
        <div class="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
          <div class="flex-1">
            <span class="font-semibold text-slate-900">{{ d.query.patientName }}</span>
            <p class="text-xs text-slate-400 mt-0.5">{{ d.query.uhid ? d.query.uhid + ' · ' : '' }}{{ d.query.ipNo ? d.query.ipNo + ' · ' : '' }}{{ d.query.ward ? d.query.department + ' · ' + d.query.ward + ' · ' : '' }}Chat with {{ d.query.peerRole }}</p>
          </div>
          <span class="chip" [class]="d.query.status === 'Answered' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'">{{ d.query.status === 'Answered' ? 'Replied' : d.query.awaitingMe ? 'Awaiting your reply' : 'Awaiting reply' }}</span>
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
        </div>

        <form class="px-5 py-4 border-t border-slate-100 flex gap-3 items-end" (ngSubmit)="send()">
          <textarea class="input flex-1 resize-none" rows="2" name="reply" [(ngModel)]="reply" placeholder="Type your response…"></textarea>
          <button type="submit" class="btn-primary" [disabled]="sending() || !reply.trim()">Send</button>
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
  base = input('/doctor');
  stamp = dateTimeOf;
  detail = signal<QueryDetail | null>(null);
  loadError = signal('');
  reply = '';
  sending = signal(false);
  error = signal('');

  constructor() {
    // new messages appear by themselves (poll every ~15 s)
    effect(() => { this.id(); this.poll.tick(); untracked(() => this.load()); });
  }

  private load() {
    this.api.query(Number(this.id())).subscribe({ next: d => this.detail.set(d), error: e => this.loadError.set(errMsg(e, 'Query not found.')) });
  }

  async send() {
    const t = this.reply.trim();
    if (!t) return;
    if (!(await this.confirm.ask({ title: 'Send response?', confirmText: 'Send' }))) return;
    this.sending.set(true); this.error.set('');
    this.api.replyQuery(Number(this.id()), t).subscribe({
      next: d => { this.detail.set(d); this.reply = ''; this.sending.set(false); },
      error: e => { this.sending.set(false); this.error.set(errMsg(e)); }
    });
  }
}
