import { Component, input } from '@angular/core';

export interface GuideItem { label: string; text: string; color: string; }

/** Status Guide strip (Dietitian and Nurse dashboards): header + one column per status (coloured name, one-line meaning), separated by thin dividers. */
@Component({
  selector: 'app-status-guide-bar',
  template: `
  <div class="bg-white border border-slate-200 rounded-2xl px-5 py-4" aria-label="Status guide">
    <div class="flex items-center gap-4 pb-3 mb-3 border-b border-slate-100">
      <h3 class="text-base font-bold text-slate-900">Status Guide</h3>
      <span class="h-5 w-px bg-slate-200"></span>
      <p class="text-sm text-slate-500">Quick reference for patient status</p>
    </div>
    <div class="grid gap-y-3" [style.grid-template-columns]="'repeat(' + items().length + ', minmax(0, 1fr))'">
      @for (g of items(); track g.label; let i = $index) {
        <div class="px-4 min-w-0" [class]="i > 0 ? 'border-l border-slate-200' : 'pl-0'">
          <p class="text-sm font-semibold" [class]="g.color">{{ g.label }}</p>
          <p class="text-xs text-slate-500 mt-0.5 leading-snug">{{ g.text }}</p>
        </div>
      }
    </div>
  </div>`
})
export class StatusGuideBarComponent {
  items = input.required<GuideItem[]>();
}
