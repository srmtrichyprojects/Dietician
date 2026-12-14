import { Component, computed, effect, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PatientRef } from '../core/models';

/** Searchable UHID + Patient name inputs: type or choose either one and the other is filled in. IP No, department and ward are fetched automatically. */
@Component({
  selector: 'app-patient-picker',
  imports: [FormsModule],
  template: `
  <div class="grid grid-cols-2 gap-3">
    <div class="relative flex flex-col gap-1.5">
      <span class="text-xs font-semibold text-slate-500">UHID</span>
      <input class="input" type="text" name="pp-uhid" autocomplete="off" placeholder="Type or select UHID…" aria-label="UHID"
             [ngModel]="uhidText()" (ngModelChange)="onUhid($event)" (focus)="uhidOpen.set(true)" (blur)="closeUhid()" />
      @if (uhidOpen()) {
        <div class="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto">
          @for (p of uhidMatches(); track p.id) {
            <button type="button" (mousedown)="pick(p)" class="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50 border-b border-slate-100 last:border-0 flex items-center justify-between gap-2">
              <span class="font-mono text-xs font-semibold text-emerald-700">{{ p.uhid }}</span>
              <span class="text-xs text-slate-500 truncate">{{ p.name }}</span>
            </button>
          } @empty {
            <div class="px-3 py-2 text-xs text-slate-400">No matching UHID</div>
          }
        </div>
      }
    </div>
    <div class="relative flex flex-col gap-1.5">
      <span class="text-xs font-semibold text-slate-500">Patient name</span>
      <input class="input" type="text" name="pp-name" autocomplete="off" placeholder="Type or select patient name…" aria-label="Patient name"
             [ngModel]="nameText()" (ngModelChange)="onName($event)" (focus)="nameOpen.set(true)" (blur)="closeName()" />
      @if (nameOpen()) {
        <div class="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto">
          @for (p of nameMatches(); track p.id) {
            <button type="button" (mousedown)="pick(p)" class="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50 border-b border-slate-100 last:border-0 flex items-center justify-between gap-2">
              <span class="font-medium text-slate-800 truncate">{{ p.name }}</span>
              <span class="font-mono text-xs text-slate-400 shrink-0">{{ p.uhid }}</span>
            </button>
          } @empty {
            <div class="px-3 py-2 text-xs text-slate-400">No matching patient</div>
          }
        </div>
      }
    </div>
  </div>
  <div class="grid grid-cols-3 gap-3">
    @for (f of fields(); track f.label) {
      <div class="flex flex-col gap-1.5"><span class="text-xs font-semibold text-slate-500">{{ f.label }}</span><div class="input bg-slate-50 text-slate-700 truncate">{{ f.value || '—' }}</div></div>
    }
  </div>`
})
export class PatientPickerComponent {
  patients = input.required<PatientRef[]>();
  selected = model<number | null>(null);

  uhidText = signal('');
  nameText = signal('');
  uhidOpen = signal(false);
  nameOpen = signal(false);

  byUhid = computed(() => [...this.patients()].sort((a, b) => a.uhid.localeCompare(b.uhid)));
  current = computed(() => this.patients().find(p => p.id === this.selected()) ?? null);

  uhidMatches = computed(() => {
    const cur = this.current();
    const q = this.uhidText().trim().toLowerCase();
    if (!q || (cur && cur.uhid.toLowerCase() === q)) return this.byUhid();
    return this.byUhid().filter(p => p.uhid.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
  });

  nameMatches = computed(() => {
    const cur = this.current();
    const q = this.nameText().trim().toLowerCase();
    if (!q || (cur && cur.name.toLowerCase() === q)) return this.patients();
    return this.patients().filter(p => p.name.toLowerCase().includes(q) || p.uhid.toLowerCase().includes(q));
  });

  fields = computed(() => {
    const p = this.current();
    return [{ label: 'IP No', value: p?.ipNo }, { label: 'Department', value: p?.department }, { label: 'Ward', value: p?.ward }];
  });

  constructor() {
    effect(() => {
      const p = this.current();
      if (p) {
        this.uhidText.set(p.uhid);
        this.nameText.set(p.name);
      } else if (this.selected() == null) {
        // clear only when parent explicitly resets after a selection
        if (this.uhidText() && this.patients().some(x => x.uhid === this.uhidText())) this.uhidText.set('');
        if (this.nameText() && this.patients().some(x => x.name === this.nameText())) this.nameText.set('');
      }
    });
  }

  onUhid(v: string) {
    this.uhidText.set(v);
    this.uhidOpen.set(true);
    const q = v.trim().toLowerCase();
    const exact = q ? this.patients().find(p => p.uhid.toLowerCase() === q) : undefined;
    if (exact) {
      this.selected.set(exact.id);
      this.nameText.set(exact.name);
    } else if (this.selected() != null) {
      this.selected.set(null);
      this.nameText.set('');
    }
  }

  onName(v: string) {
    this.nameText.set(v);
    this.nameOpen.set(true);
    const q = v.trim().toLowerCase();
    const exact = q ? this.patients().filter(p => p.name.toLowerCase() === q) : [];
    if (exact.length === 1) {
      this.selected.set(exact[0].id);
      this.uhidText.set(exact[0].uhid);
    } else if (this.selected() != null) {
      this.selected.set(null);
      this.uhidText.set('');
    }
  }

  pick(p: PatientRef) {
    this.selected.set(p.id);
    this.uhidText.set(p.uhid);
    this.nameText.set(p.name);
    this.uhidOpen.set(false);
    this.nameOpen.set(false);
  }

  closeUhid() { setTimeout(() => this.uhidOpen.set(false), 150); }
  closeName() { setTimeout(() => this.nameOpen.set(false), 150); }
}
