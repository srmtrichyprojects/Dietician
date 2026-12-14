import { Role } from './models';

/** Who can chat with whom (mirrors the API). The Queries tabs are the same list. */
export const QUERY_RECIPIENTS: Record<string, Role[]> = {
  Doctor: ['Dietitian', 'Nurse'],
  Dietitian: ['Doctor', 'Nurse', 'Kitchen'],
  Nurse: ['Doctor', 'Dietitian', 'Transport'],
  Kitchen: ['Dietitian', 'Transport'],
  Transport: ['Kitchen', 'Nurse']
};
export const recipientsOf = (r: Role): Role[] => QUERY_RECIPIENTS[r] ?? [];
export const tabsOf = recipientsOf;

/** What the "Raise query" form asks for: a patient (UHID / name), a ward (department + ward) or only the text. */
export type QueryForm = 'patient' | 'ward' | 'text';
export function formKind(me: Role, to: Role): QueryForm {
  if ((me === 'Nurse' && to === 'Transport') || (me === 'Transport' && to === 'Nurse')) return 'ward';
  if ((me === 'Kitchen' && to === 'Transport') || (me === 'Transport' && to === 'Kitchen')) return 'text';
  return 'patient';
}
