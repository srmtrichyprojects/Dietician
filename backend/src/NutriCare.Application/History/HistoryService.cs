using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Application.LabTests;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.History;

public record HistoryRowDto(
    int OrderId, DateOnly Date, string Uhid, string IpNo, string Name, string Department, string Ward,
    string Bed, string Condition, string DietType, int PatientId);

public record PlanLineDto(int DayNumber, string Slot, string Food);
public record ConsumptionLineDto(int Day, string Slot, string Food, bool Delivered, string? Response, string? Reason);

public record PatientRecordDto(
    int OrderId, string Name, string Uhid, string IpNo, string Department, string Ward, string Bed, string Condition,
    int Age, string Sex, DateOnly Date, string Mode, string Prescription, int Days, int? CurrentDay, string? DoctorName,
    string ClinicalNotes, string Remarks, bool ChartPrescribed, List<PlanLineDto> Plan,
    string ConfirmationText, List<ConsumptionLineDto> Consumption, List<LabTestDto> LabReports);

public interface IHistoryService
{
    Task<List<HistoryRowDto>> ListAsync(string? search, DateOnly? from, DateOnly? to, CancellationToken ct);
    Task<PatientRecordDto> RecordAsync(int orderId, CancellationToken ct);
}

public class HistoryService : IHistoryService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    public HistoryService(IAppDbContext db, ICurrentUser me) { _db = db; _me = me; }

    private async Task<IQueryable<DietOrder>> ScopedAsync(CancellationToken ct)
    {
        var q = _db.DietOrders.Include(o => o.Patient).ThenInclude(p => p.Ward).ThenInclude(w => w.Department).AsQueryable();
        if (_me.Role == UserRole.Doctor) q = q.Where(o => o.OrderedByDoctorId == _me.Id);
        else
        {
            var wards = await Scope.WardIdsAsync(_db, _me, ct);
            if (wards != null) q = q.Where(o => wards.Contains(o.Patient.WardId));
        }
        return q;
    }

    public async Task<List<HistoryRowDto>> ListAsync(string? search, DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var q = await ScopedAsync(ct);
        if (from.HasValue) q = q.Where(o => o.StartDate >= from.Value);
        if (to.HasValue) q = q.Where(o => o.StartDate <= to.Value);
        var s = search?.Trim().ToUpperInvariant();
        if (!string.IsNullOrEmpty(s))
            q = q.Where(o => o.Patient.Uhid.ToUpper().Contains(s) || o.Patient.IpNo.ToUpper().Contains(s) || o.Patient.Name.ToUpper().Contains(s));
        var rows = await q.OrderByDescending(o => o.StartDate).ThenBy(o => o.Patient.Name).ToListAsync(ct);
        return rows.Select(o => new HistoryRowDto(o.Id, o.StartDate, o.Patient.Uhid, o.Patient.IpNo, o.Patient.Name,
            o.Patient.Ward.Department.Name, o.Patient.Ward.Name, Labels.Bed(o.Patient.Bed), o.Patient.Condition, Labels.Mode(o.Mode), o.PatientId)).ToList();
    }

    public async Task<PatientRecordDto> RecordAsync(int orderId, CancellationToken ct)
    {
        var o = await (await ScopedAsync(ct)).Include(x => x.PlanItems).Include(x => x.Meals).Include(x => x.OrderedByDoctor)
                    .FirstOrDefaultAsync(x => x.Id == orderId, ct)
                ?? throw new AppException("Record not found.", 404);
        var p = o.Patient;

        var confirm = o.Mode switch
        {
            FeedingMode.Npo => o.NpoAcknowledged ? "NPO instruction acknowledged by the nurse" : "NPO instruction sent — nurse yet to acknowledge",
            FeedingMode.Oral => o.Confirmation switch
            {
                ConfirmationStatus.Confirmed => "Confirmed with the patient by the nurse",
                ConfirmationStatus.Declined => "Patient declined the category — nurse raised a query",
                _ => o.ChartPrescribed ? "Waiting for the nurse to confirm with the patient" : "Chart not prescribed yet"
            },
            _ => "Not applicable for this feeding mode"
        };

        var plan = o.Mode == FeedingMode.Npo
            ? new List<PlanLineDto> { new(1, "NPO", o.SubType ?? "") }
            : o.PlanItems.GroupBy(i => (i.DayNumber, i.Slot)).OrderBy(g => g.Key.DayNumber).ThenBy(g => g.Key.Slot)
                .Select(g => new PlanLineDto(g.Key.DayNumber, Labels.Slot(g.Key.Slot), string.Join(", ", g.Select(i => i.FoodName)))).ToList();

        var log = o.Meals.OrderBy(m => m.Day).ThenBy(m => m.Slot)
            .Select(m => new ConsumptionLineDto(m.Day, Labels.Slot(m.Slot), OrderRules.FoodFor(o, m.Day, m.Slot),
                m.Stage >= MealStage.Delivered, m.Response == ConsumptionResponse.None ? null : Labels.Response(m.Response), m.Reason)).ToList();

        var labRows = await _db.LabTests.AsNoTracking()
            .Include(t => t.RequestedByDoctor)
            .Include(t => t.ReportFiles)
            .Where(t => t.PatientId == p.Id)
            .OrderBy(t => t.OrderNo)
            .ThenBy(t => t.Id)
            .ToListAsync(ct);
        var labs = labRows.Select(t => new LabTestDto(
            t.Id, t.PatientId, p.Name, p.Uhid, p.IpNo, t.TestName, t.Instruction, t.Priority, t.OrderNo, t.IsMandatory, t.SortOrder, t.Status,
            t.RequestedByDoctor?.FullName ?? "", t.RequestedAtUtc, t.ReportedAtUtc,
            t.ReportFiles.OrderBy(f => f.Id).Select(f => new LabTestReportFileDto(f.Id, f.FileName, f.ContentType, f.SizeBytes, f.UploadedAtUtc)).ToList(), t.OrderCode)).ToList();

        return new PatientRecordDto(o.Id, p.Name, p.Uhid, p.IpNo, p.Ward.Department.Name, p.Ward.Name, Labels.Bed(p.Bed), p.Condition, p.Age, p.Sex,
            o.StartDate, Labels.Mode(o.Mode), Labels.Summary(o), o.Days, OrderRules.CurrentDayNumber(o, OrderRules.Today()),
            o.OrderedByDoctor?.FullName, o.ClinicalNotes, o.Remarks, o.ChartPrescribed, plan, confirm, log, labs);
    }
}
