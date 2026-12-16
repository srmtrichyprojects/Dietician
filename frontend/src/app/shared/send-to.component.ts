import { Component, input, output, signal } from '@angular/core';
import { Role } from '../core/models';

import { recipientsOf } from '../core/query-rules';

/** "Send to" button: opens a menu (only the roles allowed for the sender) and sends to the chosen recipient. */
@Component({
  selector: 'app-send-to',
  template: `
  <div class="relative">
    <button type="button" [disabled]="disabled()" (click)="open.set(!open())" aria-haspopup="menu" [attr.aria-expanded]="open()"
      class="btn-primary">
      Send to
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"/></svg>
    </button>
    @if (open() && !disabled()) {
      <div role="menu" class="absolute right-0 bottom-full mb-2 min-w-52 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-20">
        @for (r of recipients(); track r) {
          <button type="button" role="menuitem" (click)="pick(r)"
            class="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors whitespace-nowrap">{{ labelOf(r) }}</button>
        }
      </div>
    }
  </div>`
})
export class SendToComponent {
  self = input.required<Role>();
  /** limit the menu to these roles (default: everyone this role may start a query with) */
  roles = input<Role[] | null>(null);
  labels = input<Record<string, string> | null>(null);
  disabled = input(false);
  send = output<Role>();
  open = signal(false);

  recipients = () => this.roles() ?? recipientsOf(this.self());
  labelOf(r: Role) { return this.labels()?.[r] ?? r; }
  pick(r: Role) { this.open.set(false); this.send.emit(r); }
}
