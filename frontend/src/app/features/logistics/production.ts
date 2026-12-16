import { ProductionLine } from '../../core/models';

export interface WardQty { dept: string; ward: string; patients: number; qty: number; }
export interface ItemRow { key: string; id: string; item: string; unit: string; total: number; patients: number; instruction: string; wards: WardQty[]; revised: boolean; }
export interface WardItem { item: string; id: string; qty: number; unit: string; }
export interface WardReport {
  dept: string; ward: string; wardId: number; patients: number; items: WardItem[]; mealIds: number[];
  /** how many of this ward's meals are at each stage */
  preparedOnly: number[]; dispatched: number[]; delivered: number[]; received: number[];
  deliveredAtUtc: string | null; receivedAtUtc: string | null; receivedBy: string | null;
  revised: boolean;
}

const ORDER = ['Pending', 'Prepared', 'Dispatched', 'Delivered', 'Received'];
export const stageAtLeast = (l: { stage: string }, s: string) => ORDER.indexOf(l.stage) >= ORDER.indexOf(s);

export const forSlot = (lines: ProductionLine[], slot: string) => lines.filter(l => l.slot === slot);
export const mealsOf = (lines: ProductionLine[]) => [...new Map(lines.map(l => [l.mealId, l])).values()];

/** One row per food item (same unit) with the quantity summed over all patients. */
export function consolidate(lines: ProductionLine[]): ItemRow[] {
  const map = new Map<string, ItemRow & { pids: Set<number>; wpids: Map<string, Set<number>> }>();
  for (const l of lines) {
    const key = `${l.foodCode}|${l.foodName}|${l.unit}|${(l.instruction ?? '').trim()}`;   // same food with a different cooking instruction = its own row
    let r = map.get(key);
    if (!r) { r = { key, id: l.foodCode, item: l.foodName, unit: l.unit, total: 0, patients: 0, instruction: (l.instruction ?? '').trim(), wards: [], revised: false, pids: new Set(), wpids: new Map() }; map.set(key, r); }
    r.total += l.quantity; r.pids.add(l.patientId);
    if (l.itemRevised) r.revised = true;
    let w = r.wards.find(x => x.ward === l.ward);
    if (!w) { w = { dept: l.department, ward: l.ward, patients: 0, qty: 0 }; r.wards.push(w); r.wpids.set(l.ward, new Set()); }
    w.qty += l.quantity; r.wpids.get(l.ward)!.add(l.patientId);
  }
  return [...map.values()].map(r => {
    r.patients = r.pids.size; r.wards.forEach(w => (w.patients = r.wpids.get(w.ward)!.size));
    r.wards.sort((a, b) => a.ward.localeCompare(b.ward));
    return { key: r.key, id: r.id, item: r.item, unit: r.unit, total: r.total, patients: r.patients, instruction: r.instruction, wards: r.wards, revised: r.revised };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

/** Bulk quantity for each department / ward of one meal time. */
export function wardReports(lines: ProductionLine[]): WardReport[] {
  const map = new Map<string, ProductionLine[]>();
  for (const l of lines) { (map.get(l.ward) ?? map.set(l.ward, []).get(l.ward)!).push(l); }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([ward, ls]) => {
    const meals = mealsOf(ls);
    const items: WardItem[] = [];
    for (const l of ls) {
      const it = items.find(x => x.item === l.foodName && x.unit === l.unit);
      if (it) it.qty += l.quantity; else items.push({ item: l.foodName, id: l.foodCode, qty: l.quantity, unit: l.unit });
    }
    const ids = (pred: (l: ProductionLine) => boolean) => meals.filter(pred).map(m => m.mealId);
    const allDelivered = meals.length > 0 && meals.every(m => stageAtLeast(m, 'Delivered'));
    const allReceived = meals.length > 0 && meals.every(m => m.stage === 'Received');
    return {
      dept: ls[0].department, ward, wardId: ls[0].wardId, patients: new Set(ls.map(l => l.patientId)).size, items, mealIds: meals.map(m => m.mealId),
      preparedOnly: ids(m => m.stage === 'Prepared'), dispatched: ids(m => m.stage === 'Dispatched'),
      delivered: ids(m => stageAtLeast(m, 'Delivered')), received: ids(m => m.stage === 'Received'),
      deliveredAtUtc: allDelivered ? meals.map(m => m.deliveredAtUtc!).sort().at(-1)! : null,
      receivedAtUtc: allReceived ? meals.map(m => m.receivedAtUtc!).sort().at(-1)! : null,
      receivedBy: meals.map(m => m.receivedBy).find(n => !!n) ?? null,
      revised: ls.some(l => !!l.isRevised)
    };
  });
}
