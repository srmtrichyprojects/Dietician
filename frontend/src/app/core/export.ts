/** Report downloads (PDF / Excel) without any library: a tiny PDF writer and an HTML table that Excel opens as a worksheet. */
export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

// Minimal PDF writer (A4 landscape, Helvetica) so the report downloads without any library
export function makePdf(title: string, subtitle: string, headers: string[], rows: string[][], widths: number[]): Uint8Array {
  const W = 842, H = 595, M = 36, FS = 9, LH = 12;
  const ascii = (s: string) => s.replace(/\u00d7/g, 'x').replace(/[\u2013\u2014]/g, '-').replace(/\u00b7/g, '|').replace(/°/g, ' deg').replace(/[^\x20-\x7E]/g, '');
  const esc = (s: string) => ascii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const total = widths.reduce((a, b) => a + b, 0);
  const cw = widths.map(w => (w / total) * (W - 2 * M));
  const wrap = (s: string, w: number) => {
    const max = Math.max(4, Math.floor((w - 8) / (FS * 0.5)));
    const out: string[] = [];
    s.split('\n').forEach(par0 => { const par = ascii(par0);
      let line = '';
      par.split(' ').forEach(word => { if ((line + ' ' + word).trim().length > max) { if (line) out.push(line); line = word; } else line = (line + ' ' + word).trim(); });
      out.push(line);
    });
    return out;
  };
  const pages: string[] = []; let cur = ''; let y = H - M;
  const newPage = () => { if (cur) pages.push(cur); cur = ''; y = H - M; };
  const text = (x: number, yy: number, s: string, bold = false, size = FS) => { cur += `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${yy} Td (${esc(s)}) Tj ET\n`; };
  const head = () => {
    cur += `0.93 0.95 0.98 rg ${M} ${y - 16} ${W - 2 * M} 18 re f 0 g\n`;
    let x = M; headers.forEach((h, i) => { text(x + 4, y - 11, h.toUpperCase(), true, 8); x += cw[i]; }); y -= 20;
  };
  text(M, y - 12, title, true, 15); y -= 22; text(M, y - 8, subtitle, false, 9); y -= 22; head();
  rows.forEach(r => {
    const cells = r.map((c, i) => wrap(c, cw[i])); const lines = Math.max(...cells.map(c => c.length)); const h = lines * LH + 8;
    if (y - h < M) { newPage(); head(); }
    let x = M; cells.forEach((c, i) => { c.forEach((ln, k) => text(x + 4, y - 11 - k * LH, ln)); x += cw[i]; });
    y -= h; cur += `0.85 g ${M} ${y} m ${W - M} ${y} l 0.5 w S 0 g\n`;
  });
  pages.push(cur);
  const objs: string[] = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((c, i) => {
    objs[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
    objs[6 + i * 2] = `<< /Length ${c.length} >>\nstream\n${c}endstream`;
  });
  let pdf = '%PDF-1.4\n'; const offs: number[] = [];
  for (let i = 1; i < objs.length; i++) { offs[i] = pdf.length; pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(pdf, ch => ch.charCodeAt(0) & 0xff);
}

// Excel opens this HTML table as a worksheet
export function makeXls(title: string, headers: string[], rows: string[][]): string {
  const e = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1"><tr><th colspan="${headers.length}">${e(title)}</th></tr><tr>${headers.map(h => `<th>${e(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${e(c).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
}


export const MEAL_TIMES: Record<string, string> = {
  'Early Morning': '06:00', 'Breakfast': '07:30', 'Mid-Morning': '10:30', 'Lunch': '12:30', 'Evening Snack': '16:00', 'Dinner': '19:00', 'Bedtime': '21:30'
};
export const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
