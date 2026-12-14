import { Component, input, model } from '@angular/core';

/** The meal-time tabs shared by Kitchen and Transport pages. `marks[slot]` shows a small amber dot (e.g. "not prepared yet"). */
@Component({
  selector: 'app-slot-tabs',
  template: `
  <div class="px-5 pt-3 border-b border-slate-100 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    @for (s of slots(); track s) {
      <button type="button" (click)="value.set(s)" class="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors"
        [class]="s === value() ? 'text-emerald-700 border-emerald-600' : 'text-slate-400 border-transparent hover:text-slate-600'">
        {{ s }}
        @if (marks()[s]) { <span class="w-2 h-2 rounded-full" [class]="s === value() ? 'bg-emerald-400' : 'bg-amber-400'" [title]="markTitle()"></span> }
      </button>
    }
  </div>`
})
export class SlotTabsComponent {
  slots = input.required<string[]>();
  value = model.required<string>();
  marks = input<Record<string, boolean>>({});
  markTitle = input('Pending');
}
