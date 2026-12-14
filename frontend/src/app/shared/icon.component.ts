import { Component, computed, input } from '@angular/core';

const PATHS: Record<string, string> = {
  dashboard: 'M3 12l9-9 9 9M5 10v10a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V10',
  patients: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 014-4h2a4 4 0 014 4v2zM13 7a4 4 0 11-8 0 4 4 0 018 0zM17 3.13a4 4 0 010 7.75',
  chat: 'M8 10h8M8 14h5m-9 6l2.5-3H19a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v14z',
  history: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z',
  profile: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  logout: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  bell: 'M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 11-6 0',
  search: 'M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z',
  back: 'M15 19l-7-7 7-7',
  check: 'M5 13l4 4L19 7',
  x: 'M6 18L18 6M6 6l12 12',
  plan: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  foods: 'M4 3v7a2 2 0 002 2v9h2v-9a2 2 0 002-2V3M7 3v7M17 3v18m0-12h2.5a1.5 1.5 0 000-3H17',
  status: 'M13 10V3L4 14h7v7l9-11h-7z',
  oral: 'M12 6v6m0 0l-3-3m3 3l3-3M5 18h14',
  pn: 'M19 14l-7 7m0 0l-7-7m7 7V3',
  ef: 'M4 6h16M4 12h16M4 18h7',
  npo: 'M18.36 5.64l-12.72 12.72M12 21a9 9 0 100-18 9 9 0 000 18z',
  eye: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.46 12C3.73 7.94 7.52 5 12 5c4.48 0 8.27 2.94 9.54 7-1.27 4.06-5.06 7-9.54 7-4.48 0-8.27-2.94-9.54-7z',
  eyeoff: 'M3 3l18 18M10.58 10.58a2 2 0 002.84 2.84M9.88 5.09A9.77 9.77 0 0112 5c4.48 0 8.27 2.94 9.54 7a9.97 9.97 0 01-2.4 3.9M6.1 6.1A9.97 9.97 0 002.46 12c1.27 4.06 5.06 7 9.54 7 1.4 0 2.73-.28 3.95-.8',
  lab: 'M9 3h6m-5 0v5.5L5.5 17A2 2 0 007.24 20h9.52a2 2 0 001.74-3L14 8.5V3',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  download: 'M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3'
};

@Component({
  selector: 'app-icon',
  template: `<svg [attr.class]="cls()" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="d()" /></svg>`
})
export class IconComponent {
  name = input.required<string>();
  size = input('w-5 h-5');
  d = computed(() => PATHS[this.name()] ?? '');
  cls = computed(() => this.size());
}
