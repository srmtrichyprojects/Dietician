import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { ConfirmService } from '../core/confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  template: `
  @if (svc.current(); as c) {
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4" (click)="svc.answer(false)" (keydown.escape)="svc.answer(false)">
      <div role="alertdialog" aria-modal="true" [attr.aria-label]="c.title" class="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 flex flex-col gap-3 fade-in" (click)="$event.stopPropagation()">
        <p class="text-lg font-bold text-slate-900">{{ c.title }}</p>
        @if (c.message) { <p class="text-sm text-slate-600">{{ c.message }}</p> }
        <div class="flex justify-end gap-3 pt-2">
          <button type="button" class="btn-outline" (click)="svc.answer(false)">Cancel</button>
          <button #ok type="button" (click)="svc.answer(true)"
            [class]="c.danger ? 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors' : 'btn-primary'">{{ c.confirmText ?? 'Confirm' }}</button>
        </div>
      </div>
    </div>
  }`
})
export class ConfirmDialogComponent {
  svc = inject(ConfirmService);
  private ok = viewChild<ElementRef<HTMLButtonElement>>('ok');
  constructor() { effect(() => { const b = this.ok(); if (b) setTimeout(() => b.nativeElement.focus()); }); }
}
