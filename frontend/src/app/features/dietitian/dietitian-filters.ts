import { Patient } from '../../core/models';
import { MODE_FILTERS, WF_LABEL, modeLabel, wfStatus } from '../../core/util';

export const STATUS_FILTERS = ['All', ...Object.values(WF_LABEL)];
export { MODE_FILTERS };

/** Ward / Diet type / Status / search filter used by the dashboard and the planning picker. */
export function applyFilters(list: Patient[], ward: string, mode: string, status: string, q = ''): Patient[] {
  const s = q.trim().toLowerCase();
  return list.filter(p => {
    if (!p.order) return false;
    if (ward !== 'all' && p.ward !== ward) return false;
    if (mode !== 'All' && modeLabel(p.order.mode) !== mode) return false;
    if (status !== 'All' && WF_LABEL[wfStatus(p.order)] !== status) return false;
    return !s || [p.name, p.uhid, p.ipNo].some(v => v.toLowerCase().includes(s));
  });
}
