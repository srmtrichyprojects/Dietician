import { Component, input, output } from '@angular/core';
import { LabTest, LabTestReportFile } from '../../core/models';
import { dateTimeOf } from '../../core/util';

/** Shared 5-column lab tests table (responsive cards on phone) for Doctor Investigation & Lab Reports tabs. */
@Component({
  selector: 'app-doctor-lab-table',
  template: `
  <div class="hidden md:block overflow-x-auto overflow-y-hidden">
    <table class="w-full">
      <thead><tr class="bg-slate-50 border-b border-slate-200">
        <th class="th">Ordered at</th>
        <th class="th">Order No</th>
        <th class="th">Test name</th>
        <th class="th">Uploaded document</th>
        <th class="th">Uploaded at</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">
        @for (t of tests(); track t.id) {
          <tr class="hover:bg-slate-50 transition-colors align-top">
            <td class="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">{{ fmtDateTime(t.requestedAtUtc) }}</td>
            <td class="px-4 py-3.5 text-xs font-mono text-slate-600 whitespace-nowrap">{{ t.orderCode }}</td>
            <td class="px-4 py-3.5 text-sm font-semibold text-slate-800">{{ t.testName }}@if (t.isMandatory) {<span class="text-red-600">*</span>}</td>
            <td class="px-4 py-3.5 text-sm">
              @if (t.reportFiles.length) {
                <div class="flex flex-col gap-1">
                  @for (f of t.reportFiles; track f.id) {
                    <button type="button" (click)="download.emit(f)"
                      class="text-left text-xs leading-5 font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2 whitespace-nowrap">{{ f.fileName }}</button>
                  }
                </div>
              } @else {
                <span class="text-xs text-slate-400">Awaiting upload</span>
              }
            </td>
            <td class="px-4 py-3.5 text-xs">
              @if (t.reportFiles.length) {
                <div class="flex flex-col gap-1">
                  @for (f of t.reportFiles; track f.id) {
                    <span class="text-xs leading-5 text-slate-500 whitespace-nowrap">{{ fmtDateTime(f.uploadedAtUtc) }}</span>
                  }
                </div>
              } @else {
                <span class="text-slate-400">-</span>
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="5" class="px-5 py-10 text-center text-sm text-slate-400">{{ emptyText() }}</td></tr>
        }
      </tbody>
    </table>
  </div>

  <div class="md:hidden divide-y divide-slate-100">
    @for (t of tests(); track t.id) {
      <div class="p-4 flex flex-col gap-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="text-sm font-semibold text-slate-800">{{ t.testName }}@if (t.isMandatory) {<span class="text-red-600">*</span>}</p>
            <p class="text-xs text-slate-500 mt-0.5">Ordered at: {{ fmtDateTime(t.requestedAtUtc) }}</p>
          </div>
          <span class="text-xs font-mono text-slate-500 whitespace-nowrap">{{ t.orderCode }}</span>
        </div>
        <div class="pt-2 border-t border-slate-100 flex flex-col gap-1.5">
          @if (t.reportFiles.length) {
            @for (f of t.reportFiles; track f.id) {
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <button type="button" (click)="download.emit(f)"
                  class="text-left text-xs font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted underline-offset-2">{{ f.fileName }}</button>
                <span class="text-[11px] text-slate-400 whitespace-nowrap">{{ fmtDateTime(f.uploadedAtUtc) }}</span>
              </div>
            }
          } @else {
            <div class="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>Awaiting upload</span>
              <span>-</span>
            </div>
          }
        </div>
      </div>
    } @empty {
      <div class="px-5 py-10 text-center text-sm text-slate-400">{{ emptyText() }}</div>
    }
  </div>`
})
export class DoctorLabTableComponent {
  tests = input.required<LabTest[]>();
  emptyText = input('No lab tests ordered.');
  download = output<LabTestReportFile>();
  fmtDateTime = dateTimeOf;
}
