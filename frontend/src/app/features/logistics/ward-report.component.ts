import { Component, input, output } from '@angular/core';
import { fmtQty } from '../../core/export';
import { KitchenFeedback } from '../../core/models';
import { feedbackRatingClass, timeOf } from '../../core/util';
import { WardReport } from './production';

/** Dispatch report table: bulk food for each department / ward (Kitchen view, and the Transport team's delivery list). */
@Component({
  selector: 'app-ward-report',
  template: `
  <div class="overflow-x-auto overflow-y-hidden">
    <table class="w-full">
      <thead><tr class="bg-slate-50 border-b border-slate-200">
        <th class="th">Department</th><th class="th">Ward</th><th class="th">Food ID</th><th class="th">Food items &amp; quantity</th><th class="th">Action</th>
        @if (showReceived()) { <th class="th">Received by</th> }
      </tr></thead>
      <tbody class="divide-y divide-slate-100">
        @for (w of rows(); track w.ward) {
          <tr class="hover:bg-slate-50 transition-colors align-top">
            <td class="px-4 py-3.5 text-sm text-slate-700 whitespace-nowrap">{{ w.dept }}</td>
            <td class="px-4 py-3.5 text-sm font-semibold text-slate-800 whitespace-nowrap">{{ w.ward }}</td>
            <td class="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">@for (i of w.items; track i.id + i.item + i.unit) { <div>{{ i.id }}</div> }</td>
            <td class="px-4 py-3.5 text-sm text-slate-700 min-w-[320px]">
              @for (i of w.items; track i.id + i.item + i.unit) { <div>{{ i.item }} × {{ fmt(i.qty) }} {{ i.unit }}</div> }
              @if (showFeedback()) {
                @for (fb of feedbacksFor(w.ward); track $index) {
                  <div class="mt-2 pt-2 border-t border-slate-100 flex items-center gap-2 flex-wrap text-xs">
                    <span class="text-slate-400 font-medium">Feedback · {{ fb.ward }} · {{ fb.mealSlot }}:</span>
                    <span class="chip text-[11px]" [class]="fbChip(fb.rating)">{{ fb.rating }}</span>
                    @if (fb.comment) { <span class="text-slate-600">{{ fb.comment }}</span> }
                  </div>
                }
              }
            </td>
            <td class="px-4 py-3.5 whitespace-nowrap">
              @if (w.deliveredAtUtc) { <span class="chip bg-emerald-50 text-emerald-700 border-emerald-200">Delivered {{ time(w.deliveredAtUtc) }}</span> }
              @else if (canDeliver() && w.dispatched.length > 0) {
                <button type="button" class="btn-primary py-1.5 px-4" [disabled]="busy() || deliverDisabled()" [title]="deliverDisabled() ? deliverHint() : ''" (click)="deliver.emit(w)">Mark delivered</button>
              } @else { <span class="chip bg-amber-50 text-amber-700 border-amber-200">Not delivered</span> }
            </td>
            @if (showReceived()) {
              <td class="px-4 py-3.5 text-sm whitespace-nowrap">
                @if (w.receivedAtUtc) { <span class="text-slate-800 font-medium">{{ w.receivedBy ?? 'Ward nurse' }}</span> <span class="text-xs text-slate-400">{{ time(w.receivedAtUtc) }}</span> }
                @else if (w.deliveredAtUtc) { <span class="text-xs text-amber-700">Awaiting nurse sign-off</span> }
                @else { <span class="text-slate-300">—</span> }
              </td>
            }
          </tr>
        } @empty {
          <tr><td colspan="6" class="py-12 text-center text-slate-400 text-sm">{{ empty() }}</td></tr>
        }
      </tbody>
    </table>
  </div>`
})
export class WardReportComponent {
  rows = input.required<WardReport[]>();
  empty = input('No wards have this meal today.');
  showReceived = input(false);
  canDeliver = input(false);
  deliverDisabled = input(false);
  deliverHint = input('');
  busy = input(false);
  showFeedback = input(false);
  feedbacksByWard = input<Record<string, KitchenFeedback[]>>({});
  deliver = output<WardReport>();
  fmt = fmtQty; time = timeOf; fbChip = feedbackRatingClass;
  feedbacksFor = (ward: string) => this.feedbacksByWard()[ward] ?? [];
}
