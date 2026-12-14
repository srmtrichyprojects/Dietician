using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Application.LabTests;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Patients;

public record PatientMeDto(
    int Id, string Name, string Uhid, DateOnly DateOfBirth, int Age, string Sex,
    bool HasPlan, string? PatientType, string? DietType, int? Days, DateOnly? StartDate, DateOnly? EndDate,
    int? CurrentDay, int? CurrentVersion);

public record PatientFoodEntryDto(string FoodName, decimal Servings, string Unit, int Calories);
public record PatientMealSlotDto(
    string Slot, string State, int SlotCalories, List<PatientFoodEntryDto> Items,
    string ConsumptionStatus, DateTime? ReportedAtUtc);

public record PatientTodayDietDto(
    DateOnly Today, int? CurrentDay, int? TotalDays, string? PatientType, string? DietType,
    bool HasPlanForToday, int TotalCalories, List<PatientMealSlotDto> Slots);

public record PatientPlanDayDto(int DayNumber, DateOnly Date, int TotalCalories, List<PatientMealSlotDto> Slots);
public record PatientDietPlanDto(
    bool HasPlan, string? PatientType, string? DietType, int Days, DateOnly? StartDate, DateOnly? EndDate,
    int CurrentVersion, int? CurrentDay, List<PatientPlanDayDto> DayPlans);

public record PatientLabFileDto(int Id, string FileName, string ContentType, long SizeBytes, DateTime UploadedAtUtc);
public record PatientLabTestDto(
    int Id, string TestName, DateTime RequestedAtUtc, string Status, DateTime? ReportedAtUtc,
    List<PatientLabFileDto> ReportFiles);

public interface IPatientPortalService
{
    Task<PatientMeDto> GetMeAsync(CancellationToken ct);
    Task<PatientTodayDietDto> GetTodayDietAsync(CancellationToken ct);
    Task<PatientDietPlanDto> GetDietPlanAsync(CancellationToken ct);
    Task<List<PatientLabTestDto>> GetLabTestsAsync(CancellationToken ct);
    Task<ReportFileDownload> DownloadLabReportAsync(int fileId, CancellationToken ct);
}

public class PatientPortalService : IPatientPortalService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;

    public PatientPortalService(IAppDbContext db, ICurrentUser me) { _db = db; _me = me; }

    private async Task<Patient> CurrentPatientAsync(CancellationToken ct)
    {
        if (_me.PatientId <= 0) throw new AppException("Patient session invalid.", 401);
        var p = await _db.Patients.AsNoTracking().FirstOrDefaultAsync(x => x.Id == _me.PatientId && x.IsAdmitted, ct);
        return p ?? throw new AppException("Patient record unavailable.", 403);
    }

    private async Task<DietOrder?> ActiveOrderAsync(int patientId, CancellationToken ct) =>
        await _db.DietOrders.AsNoTracking()
            .Include(o => o.PlanItems)
            .Include(o => o.Meals)
            .FirstOrDefaultAsync(o => o.PatientId == patientId && o.IsActive, ct);

    private static string MealState(MealTracking? m)
    {
        if (m == null) return "Planned";
        if (m.Response != ConsumptionResponse.None) return "Consumed";
        if (m.Stage is MealStage.Delivered or MealStage.Received) return "Delivered";
        if (m.Stage == MealStage.Dispatched) return "Dispatched";
        return "Planned";
    }

    private static List<PatientMealSlotDto> BuildDaySlots(DietOrder o, int day)
    {
        var items = o.PlanItems.Where(i => i.DayNumber == day).ToList();
        return items.GroupBy(i => i.Slot).OrderBy(g => g.Key)
            .Select(g =>
            {
                var tracking = o.Meals.FirstOrDefault(m => m.Day == day && m.Slot == g.Key);
                var foods = g.OrderBy(i => i.Id).Select(i => new PatientFoodEntryDto(i.FoodName, i.Quantity, i.Unit, i.Calories)).ToList();
                var (consStatus, reportedAt) = tracking == null
                    ? ("Not served yet", (DateTime?)null)
                    : tracking.Response != ConsumptionResponse.None
                        ? (Labels.Response(tracking.Response), tracking.ReportedAtUtc)
                        : tracking.Stage >= MealStage.Delivered
                            ? ("Consumption not recorded", (DateTime?)null)
                            : ("Not served yet", (DateTime?)null);
                return new PatientMealSlotDto(Labels.Slot(g.Key), MealState(tracking), foods.Sum(x => x.Calories), foods, consStatus, reportedAt);
            }).ToList();
    }

    public async Task<PatientMeDto> GetMeAsync(CancellationToken ct)
    {
        var p = await CurrentPatientAsync(ct);
        var o = await ActiveOrderAsync(p.Id, ct);
        var today = OrderRules.Today();
        var hasPlan = o != null && o.ChartPrescribed && o.Mode != FeedingMode.Npo && o.PlanItems.Any();
        DateOnly? end = o != null ? o.StartDate.AddDays(Math.Max(1, o.Days) - 1) : null;
        return new PatientMeDto(
            p.Id, p.Name, p.Uhid, p.DateOfBirth, p.Age, p.Sex, hasPlan,
            o != null ? Labels.PatientType(o.PatientType) : null,
            o != null ? (o.DietName ?? o.SubType) : null,
            o?.Days, o?.StartDate, end,
            o != null ? OrderRules.CurrentDayNumber(o, today) : null,
            o?.CurrentVersion);
    }

    public async Task<PatientTodayDietDto> GetTodayDietAsync(CancellationToken ct)
    {
        var p = await CurrentPatientAsync(ct);
        var o = await ActiveOrderAsync(p.Id, ct);
        var today = OrderRules.Today();
        if (o == null || !o.ChartPrescribed || o.Mode == FeedingMode.Npo)
            return new PatientTodayDietDto(today, null, o?.Days, o != null ? Labels.PatientType(o.PatientType) : null, o != null ? (o.DietName ?? o.SubType) : null, false, 0, new());

        var curDay = OrderRules.CurrentDayNumber(o, today);
        if (!curDay.HasValue)
            return new PatientTodayDietDto(today, null, o.Days, Labels.PatientType(o.PatientType), o.DietName ?? o.SubType, false, 0, new());

        var slots = BuildDaySlots(o, curDay.Value);
        if (slots.Count == 0)
            return new PatientTodayDietDto(today, curDay.Value, o.Days, Labels.PatientType(o.PatientType), o.DietName ?? o.SubType, false, 0, new());

        return new PatientTodayDietDto(
            today, curDay.Value, o.Days, Labels.PatientType(o.PatientType), o.DietName ?? o.SubType,
            true, slots.Sum(s => s.SlotCalories), slots);
    }

    public async Task<PatientDietPlanDto> GetDietPlanAsync(CancellationToken ct)
    {
        var p = await CurrentPatientAsync(ct);
        var o = await ActiveOrderAsync(p.Id, ct);
        if (o == null || !o.ChartPrescribed || o.Mode == FeedingMode.Npo || !o.PlanItems.Any())
            return new PatientDietPlanDto(false, o != null ? Labels.PatientType(o.PatientType) : null, o != null ? (o.DietName ?? o.SubType) : null, 0, null, null, 1, null, new());

        var today = OrderRules.Today();
        var days = Math.Max(1, o.Days);
        var dayPlans = new List<PatientPlanDayDto>();
        for (var d = 1; d <= days; d++)
        {
            var slots = BuildDaySlots(o, d);
            dayPlans.Add(new PatientPlanDayDto(d, o.StartDate.AddDays(d - 1), slots.Sum(s => s.SlotCalories), slots));
        }

        return new PatientDietPlanDto(
            true, Labels.PatientType(o.PatientType), o.DietName ?? o.SubType, days,
            o.StartDate, o.StartDate.AddDays(days - 1), o.CurrentVersion, OrderRules.CurrentDayNumber(o, today), dayPlans);
    }

    public async Task<List<PatientLabTestDto>> GetLabTestsAsync(CancellationToken ct)
    {
        var p = await CurrentPatientAsync(ct);
        var rows = await _db.LabTests.AsNoTracking()
            .Include(t => t.ReportFiles)
            .Where(t => t.PatientId == p.Id)
            .OrderByDescending(t => t.RequestedAtUtc)
            .ThenBy(t => t.Id)
            .ToListAsync(ct);

        return rows.Select(t => new PatientLabTestDto(
            t.Id, t.TestName, t.RequestedAtUtc, t.Status.ToString(), t.ReportedAtUtc,
            t.Status == LabTestStatus.Reported
                ? t.ReportFiles.OrderBy(f => f.Id).Select(f => new PatientLabFileDto(f.Id, f.FileName, f.ContentType, f.SizeBytes, f.UploadedAtUtc)).ToList()
                : new List<PatientLabFileDto>())).ToList();
    }

    public async Task<ReportFileDownload> DownloadLabReportAsync(int fileId, CancellationToken ct)
    {
        var p = await CurrentPatientAsync(ct);
        var file = await _db.LabTestReportFiles
            .Include(f => f.LabTest)
            .FirstOrDefaultAsync(f => f.Id == fileId, ct)
            ?? throw new AppException("Report file not found.", 404);

        if (file.LabTest.PatientId != p.Id)
            throw new AppException("You cannot access this report.", 403);

        return await LabTestService.ReadReportFileAsync(file, ct);
    }
}
