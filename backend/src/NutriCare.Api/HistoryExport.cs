using System.Text;
using ClosedXML.Excel;
using NutriCare.Application.History;

namespace NutriCare.Api;

/// <summary>Builds the History downloads: the whole table as an Excel workbook (patient names jump to a per-patient sheet) and one patient's record as a PDF.</summary>
public static class HistoryExport
{
    private static string Dt(DateTime utc) => utc.AddHours(5.5).ToString("dd/MM/yyyy HH:mm");

    public static byte[] Workbook(List<HistoryRowDto> rows, List<PatientRecordDto> records)
    {
        using var wb = new XLWorkbook();
        var main = wb.AddWorksheet("History");
        string[] heads = { "UHID / Name", "IP No", "Department", "Ward", "Bed No", "Condition", "Diet Type", "Record Date" };
        for (var c = 0; c < heads.Length; c++)
        {
            var cell = main.Cell(1, c + 1);
            cell.Value = heads[c];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#DCFCE7");
        }

        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "History" };
        var sheetFor = new Dictionary<int, string>();
        foreach (var r in records)
        {
            var baseName = r.Uhid.Length > 28 ? r.Uhid[..28] : r.Uhid;
            var name = baseName; var n = 2;
            while (!used.Add(name)) name = $"{baseName} ({n++})";
            sheetFor[r.OrderId] = name;
        }

        var row = 2;
        foreach (var h in rows)
        {
            var cell = main.Cell(row, 1);
            cell.Value = $"{h.Uhid} - {h.Name}";
            if (sheetFor.TryGetValue(h.OrderId, out var sheet))
            {
                cell.SetHyperlink(new XLHyperlink($"'{sheet}'!A1"));
                cell.Style.Font.FontColor = XLColor.FromHtml("#047857");
                cell.Style.Font.Underline = XLFontUnderlineValues.Single;
            }
            main.Cell(row, 2).Value = h.IpNo;
            main.Cell(row, 3).Value = h.Department;
            main.Cell(row, 4).Value = h.Ward;
            main.Cell(row, 5).Value = h.Bed;
            main.Cell(row, 6).Value = h.Condition;
            main.Cell(row, 7).Value = h.DietType;
            main.Cell(row, 8).Value = h.Date.ToString("dd/MM/yyyy");
            row++;
        }
        main.Columns().AdjustToContents();
        main.SheetView.FreezeRows(1);

        foreach (var r in records)
        {
            var ws = wb.AddWorksheet(sheetFor[r.OrderId]);
            var back = ws.Cell(1, 1);
            back.Value = "< Back to History";
            back.SetHyperlink(new XLHyperlink("'History'!A1"));
            back.Style.Font.FontColor = XLColor.FromHtml("#047857");
            ws.Cell(2, 1).Value = $"{r.Name} ({r.Uhid})";
            ws.Cell(2, 1).Style.Font.Bold = true;
            ws.Cell(2, 1).Style.Font.FontSize = 14;
            var i = 4;
            void Pair(string k, string v) { ws.Cell(i, 1).Value = k; ws.Cell(i, 1).Style.Font.Bold = true; ws.Cell(i, 2).Value = v; i++; }
            void Section(string t) { i++; ws.Cell(i, 1).Value = t; ws.Cell(i, 1).Style.Font.Bold = true; ws.Cell(i, 1).Style.Fill.BackgroundColor = XLColor.FromHtml("#DCFCE7"); i++; }
            Pair("UHID", r.Uhid); Pair("IP No", r.IpNo); Pair("Department", r.Department); Pair("Ward", r.Ward); Pair("Bed No", r.Bed);
            Pair("Record date", r.Date.ToString("dd/MM/yyyy")); Pair("Condition", r.Condition); Pair("Age / Sex", $"{r.Age} yrs / {r.Sex}");

            Section("Doctor's review");
            Pair("Feeding mode", r.Mode); Pair("Prescription", r.Prescription); Pair("Duration", $"{r.Days} days");
            Pair("Ordered by", r.DoctorName ?? "-"); Pair("Clinical notes", string.IsNullOrWhiteSpace(r.ClinicalNotes) ? "-" : r.ClinicalNotes);
            Pair("Remarks", string.IsNullOrWhiteSpace(r.Remarks) ? "-" : r.Remarks);

            Section("Dietitian's diet plan");
            if (r.Plan.Count == 0) ws.Cell(i++, 1).Value = "No diet plan on record.";
            foreach (var p in r.Plan) { ws.Cell(i, 1).Value = $"Day {p.DayNumber} - {p.Slot}"; ws.Cell(i, 2).Value = p.Food; i++; }

            Section("Nurse confirmation");
            ws.Cell(i++, 1).Value = r.ConfirmationText;

            Section("Consumption log");
            if (r.Consumption.Count == 0) ws.Cell(i++, 1).Value = "No consumption reports on record.";
            foreach (var c in r.Consumption)
            {
                ws.Cell(i, 1).Value = $"Day {c.Day} - {c.Slot}";
                ws.Cell(i, 2).Value = c.Food;
                ws.Cell(i, 3).Value = !c.Delivered ? "Not delivered yet" : (c.Response ?? "Awaiting nurse report") + (string.IsNullOrWhiteSpace(c.Reason) ? "" : $" ({c.Reason})");
                i++;
            }

            Section("Lab reports");
            if (r.LabReports.Count == 0) ws.Cell(i++, 1).Value = "No lab reports for this patient.";
            foreach (var t in r.LabReports.OrderBy(t => t.RequestedAtUtc))
            {
                ws.Cell(i, 1).Value = t.OrderCode;
                ws.Cell(i, 2).Value = Dt(t.RequestedAtUtc);
                ws.Cell(i, 3).Value = t.TestName + (t.IsMandatory ? " *" : "");
                ws.Cell(i, 4).Value = t.ReportFiles.Count == 0 ? "Awaiting upload" : string.Join(", ", t.ReportFiles.Select(f => $"{f.FileName} ({Dt(f.UploadedAtUtc)})"));
                i++;
            }
            ws.Column(1).Width = 26; ws.Column(2).Width = 34; ws.Column(3).Width = 40; ws.Column(4).Width = 50;
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    // ───────── minimal text PDF (A4, Helvetica) ─────────
    public static byte[] RecordPdf(PatientRecordDto r)
    {
        var lines = new List<(string Text, bool Bold)>();
        void L(string t = "", bool bold = false) => lines.Add((t, bold));
        void Section(string t) { L(); L(t, true); L(new string('-', 70)); }

        L("COMPLETE PATIENT RECORD", true);
        L($"{r.Name}  ({r.Uhid})");
        Section("Patient details");
        L($"IP No: {r.IpNo}    Department: {r.Department}    Ward: {r.Ward}    Bed: {r.Bed}");
        L($"Record date: {r.Date:dd/MM/yyyy}    Age / Sex: {r.Age} yrs / {r.Sex}");
        L($"Condition: {r.Condition}");
        Section("Doctor's review");
        L($"{r.Mode} - {r.Prescription} - {r.Days} days");
        L($"Ordered by: {r.DoctorName ?? "-"}");
        L($"Clinical notes: {(string.IsNullOrWhiteSpace(r.ClinicalNotes) ? "-" : r.ClinicalNotes)}");
        L($"Remarks: {(string.IsNullOrWhiteSpace(r.Remarks) ? "-" : r.Remarks)}");
        Section("Dietitian's diet plan");
        if (r.Plan.Count == 0) L("No diet plan on record.");
        foreach (var p in r.Plan) L($"{(r.Days > 1 ? $"Day {p.DayNumber} - " : "")}{p.Slot}: {p.Food}");
        Section("Nurse confirmation");
        L(r.ConfirmationText);
        Section("Consumption log");
        if (r.Consumption.Count == 0) L("No consumption reports on record.");
        foreach (var c in r.Consumption)
            L($"Day {c.Day} - {c.Slot}: {c.Food} - {(!c.Delivered ? "Not delivered yet" : c.Response ?? "Awaiting nurse report")}{(string.IsNullOrWhiteSpace(c.Reason) ? "" : $" ({c.Reason})")}");
        Section("Lab reports");
        if (r.LabReports.Count == 0) L("No lab reports for this patient.");
        foreach (var t in r.LabReports.OrderBy(t => t.RequestedAtUtc))
        {
            L($"{t.OrderCode} | {Dt(t.RequestedAtUtc)} | {t.TestName}{(t.IsMandatory ? "*" : "")}");
            L("    " + (t.ReportFiles.Count == 0 ? "Awaiting upload" : string.Join(", ", t.ReportFiles.Select(f => $"{f.FileName} ({Dt(f.UploadedAtUtc)})"))));
        }
        return SimplePdf(lines);
    }

    private static string Clean(string s)
    {
        var sb = new StringBuilder();
        foreach (var ch in s)
        {
            sb.Append(ch switch
            {
                '→' => '>', '—' => '-', '–' => '-', '·' => '-', '•' => '-', '’' => '\'', '‘' => '\'', '“' => '"', '”' => '"',
                '\\' => '/', '(' => '[', ')' => ']',
                _ when ch < 32 || ch > 126 => '?',
                _ => ch
            });
        }
        return sb.ToString();
    }

    private static List<string> Wrap(string s, int width)
    {
        var res = new List<string>();
        s = Clean(s);
        while (s.Length > width)
        {
            var cut = s.LastIndexOf(' ', width);
            if (cut <= 0) cut = width;
            res.Add(s[..cut]);
            s = s[cut..].TrimStart();
        }
        res.Add(s);
        return res;
    }

    private static byte[] SimplePdf(List<(string Text, bool Bold)> lines)
    {
        const int perPage = 52;
        var wrapped = new List<(string Text, bool Bold)>();
        foreach (var (t, b) in lines) foreach (var part in Wrap(t, 92)) wrapped.Add((part, b));
        var pages = wrapped.Chunk(perPage).ToList();
        if (pages.Count == 0) pages.Add(Array.Empty<(string, bool)>());

        var objs = new List<string>();
        // 1 catalog, 2 pages, 3 font regular, 4 font bold, then page/content pairs
        objs.Add("<< /Type /Catalog /Pages 2 0 R >>");
        var kids = string.Join(" ", pages.Select((_, i) => $"{5 + i * 2} 0 R"));
        objs.Add($"<< /Type /Pages /Kids [{kids}] /Count {pages.Count} >>");
        objs.Add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
        objs.Add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        for (var i = 0; i < pages.Count; i++)
        {
            objs.Add($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {6 + i * 2} 0 R >>");
            var sb = new StringBuilder("BT\n");
            var y = 800;
            foreach (var (text, bold) in pages[i])
            {
                sb.Append($"/{(bold ? "F2" : "F1")} {(bold ? 11 : 10)} Tf 1 0 0 1 40 {y} Tm ({text}) Tj\n");
                y -= 15;
            }
            sb.Append("ET");
            var content = sb.ToString();
            objs.Add($"<< /Length {Encoding.ASCII.GetByteCount(content)} >>\nstream\n{content}\nendstream");
        }

        using var ms = new MemoryStream();
        void W(string s) { var b = Encoding.ASCII.GetBytes(s); ms.Write(b, 0, b.Length); }
        W("%PDF-1.4\n");
        var offsets = new List<long>();
        for (var i = 0; i < objs.Count; i++)
        {
            offsets.Add(ms.Position);
            W($"{i + 1} 0 obj\n{objs[i]}\nendobj\n");
        }
        var xref = ms.Position;
        W($"xref\n0 {objs.Count + 1}\n0000000000 65535 f \n");
        foreach (var o in offsets) W($"{o:0000000000} 00000 n \n");
        W($"trailer\n<< /Size {objs.Count + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF");
        return ms.ToArray();
    }
}
