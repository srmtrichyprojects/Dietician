const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-25" -> "25 Nov 2026" */
export function isoToDisp(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${parseInt(d, 10)} ${MONTHS[parseInt(m, 10) - 1]} ${y}`;
}

/** UTC timestamp from the API -> local clock time, e.g. "11:20 AM" */
export function timeOf(utc: string): string {
  return new Date(utc).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function dateTimeOf(utc: string): string {
  const d = new Date(utc);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${timeOf(utc)}`;
}

/** Local calendar date YYYY-MM-DD for a UTC timestamp or Date. */
export function localIsoDate(utcOrDate: string | Date): string {
  const d = typeof utcOrDate === 'string' ? new Date(utcOrDate) : utcOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayLong(): string {
  return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function responseClass(r: string | null): string {
  if (r === 'Fully consumed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (r === 'Partially consumed') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-red-50 text-red-700 border-red-200';
}

export function feedbackRatingClass(r: string | null | undefined): string {
  switch (r) {
    case 'Poor': return 'bg-red-50 text-red-700 border-red-200';
    case 'Fair': return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Good': return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Very Good': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Excellent': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    default: return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export const MODE_API: Record<string, 'Oral' | 'Parenteral' | 'Enteral' | 'Npo'> = {
  oral: 'Oral', pn: 'Parenteral', ef: 'Enteral', npo: 'Npo'
};

import type { FoodStatus, LabTest } from './models';

/** Dietitian's list statuses. Pending = chart not sent to anyone yet (a draft may be saved) · Sent to nurse · Yet to freeze (nurse confirmed) · Queried (nurse raised a query) · Freezed. */
export type Wf = 'pending' | 'sent' | 'yet-to-freeze' | 'queried' | 'freezed';
export const WF_LABEL: Record<Wf, string> = { 'pending': 'Pending', 'sent': 'Sent to nurse', 'yet-to-freeze': 'Yet to freeze', 'queried': 'Queried', 'freezed': 'Freezed' };
export const WF_CHIP: Record<Wf, string> = {
  'pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'sent': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'yet-to-freeze': 'bg-blue-50 text-blue-700 border-blue-200',
  'queried': 'bg-red-50 text-red-700 border-red-200',
  'freezed': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};
export const WF_RANK: Record<Wf, number> = { 'pending': 0, 'queried': 1, 'yet-to-freeze': 2, 'sent': 3, 'freezed': 4 };

const STATUS_TO_WF: Record<string, Wf> = {
  'Pending': 'pending',
  'Sent to nurse': 'sent',
  'Yet to freeze': 'yet-to-freeze',
  'Queried': 'queried',
  'Freezed': 'freezed'
};

export function wfStatus(o: FoodStatus | null): Wf {
  if (!o) return 'pending';
  if (o.status && STATUS_TO_WF[o.status]) return STATUS_TO_WF[o.status];
  if (!o.chartPrescribed) return 'pending';
  if (o.frozen) return 'freezed';
  if (o.mode === 'Oral' && o.confirmation === 'Pending') return 'sent';
  if (o.mode === 'Oral' && o.confirmation === 'Declined') return 'queried';
  if (o.mode === 'Npo') return 'sent';                 // NPO: waiting for the nurse to acknowledge (then it is Freezed)
  return 'yet-to-freeze';
}

export const MODE_FILTERS = ['All', 'Oral Diet', 'Parenteral Nutrition', 'Enteral Feeding', 'NPO'];
export const modeLabel = (m: string) => ({ Oral: 'Oral Diet', Parenteral: 'Parenteral Nutrition', Enteral: 'Enteral Feeding', Npo: 'NPO' } as Record<string, string>)[m] ?? m;

/** "Early Morning" / "Mid-Morning" -> the enum name the API expects ("EarlyMorning", "MidMorning") */
export const slotKey = (label: string) => label.replace(/[ -]/g, '');

/** Group lab tests by local order date, newest day first, Order No ascending within each day. */
export function groupLabTestsByDay(tests: LabTest[]): { dateIso: string; dateLabel: string; tests: LabTest[] }[] {
  const map = new Map<string, LabTest[]>();
  for (const t of tests) {
    const k = localIsoDate(t.requestedAtUtc);
    const list = map.get(k);
    if (list) list.push(t);
    else map.set(k, [t]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dateIso, group]) => ({
      dateIso,
      dateLabel: isoToDisp(dateIso),
      tests: [...group].sort((a, b) => a.orderNo - b.orderNo || a.id - b.id)
    }));
}
