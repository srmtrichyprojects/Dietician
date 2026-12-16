using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Patients;

public interface IPatientService
{
    Task<List<PatientListItemDto>> ListAsync(CancellationToken ct);
    Task<PatientListItemDto> GetAsync(int id, CancellationToken ct);
    Task<List<PatientRefDto>> RefsAsync(CancellationToken ct);
    Task<FoodStatusDto> PlaceOrderAsync(PlaceOrderRequest req, CancellationToken ct);
    Task<FoodStatusDto> UpdateOrderAsync(int orderId, PlaceOrderRequest req, CancellationToken ct);
}

public class PatientService : IPatientService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    private readonly IAuditLogger _audit;
    public PatientService(IAppDbContext db, ICurrentUser me, IAuditLogger audit) { _db = db; _me = me; _audit = audit; }

    private async Task<IQueryable<Patient>> ScopedPatientsAsync(CancellationToken ct)
    {
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        var q = _db.Patients.Include(p => p.Ward).ThenInclude(w => w.Department).Where(p => p.IsAdmitted);
        if (wards != null) q = q.Where(p => wards.Contains(p.WardId));
        return q;
    }

    private static PatientListItemDto ToDto(Patient p, DietOrder? o, DateOnly today, bool includeAllergies, bool hasPendingQuery) => new(
        p.Id, p.Uhid, p.IpNo, p.Name, p.Age, p.Sex, p.WardId, p.Ward.Name, p.Ward.Department.Name,
        Labels.Bed(p.Bed), p.Condition, p.AdmittedOn, o != null, o == null ? null : OrderMapper.ToFoodStatus(o, today, includeAllergies, hasPendingQuery));

    public async Task<List<PatientListItemDto>> ListAsync(CancellationToken ct)
    {
        var patients = await (await ScopedPatientsAsync(ct)).OrderBy(p => p.Ward.Name).ThenBy(p => p.Bed).ToListAsync(ct);
        var ids = patients.Select(p => p.Id).ToList();
        var orders = await _db.DietOrders.Include(o => o.PlanItems).Include(o => o.Meals).Include(o => o.AssignedDietitian)
            .Where(o => o.IsActive && ids.Contains(o.PatientId)).ToListAsync(ct);
        var pendingQueryPatientIds = (await _db.Queries
            .Where(q => q.Status == QueryStatus.Pending && q.PatientId != null && ids.Contains(q.PatientId.Value))
            .Select(q => q.PatientId!.Value)
            .Distinct()
            .ToListAsync(ct)).ToHashSet();
        var today = OrderRules.Today();
        var includeAllergies = _me.Role == UserRole.Doctor;
        return patients.Select(p => ToDto(p, orders.FirstOrDefault(o => o.PatientId == p.Id), today, includeAllergies, pendingQueryPatientIds.Contains(p.Id))).ToList();
    }

    public async Task<PatientListItemDto> GetAsync(int id, CancellationToken ct)
    {
        var p = await (await ScopedPatientsAsync(ct)).FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw new AppException("Patient not found.", 404);
        var o = await _db.DietOrders.Include(x => x.PlanItems).Include(x => x.Meals).Include(x => x.AssignedDietitian)
            .FirstOrDefaultAsync(x => x.IsActive && x.PatientId == id, ct);
        var hasPendingQuery = await _db.Queries.AnyAsync(q => q.PatientId == id && q.Status == QueryStatus.Pending, ct);
        return ToDto(p, o, OrderRules.Today(), _me.Role == UserRole.Doctor, hasPendingQuery);
    }

    public async Task<List<PatientRefDto>> RefsAsync(CancellationToken ct)
    {
        var q = _me.Role == UserRole.Nurse ? await ScopedPatientsAsync(ct) : _db.Patients.Include(p => p.Ward).ThenInclude(w => w.Department).Where(p => p.IsAdmitted);
        var patients = await q.OrderBy(p => p.Name).ToListAsync(ct);
        var pids = patients.Select(p => p.Id).ToList();
        var wids = patients.Select(p => p.WardId).Distinct().ToList();
        var owners = await NutriCare.Application.Queries.QueryRules.OwnersAsync(_db, pids, ct);
        var nurses = await NutriCare.Application.Queries.QueryRules.WardNursesAsync(_db, wids, ct);
        return patients.Select(p =>
        {
            owners.TryGetValue(p.Id, out var o);
            nurses.TryGetValue(p.WardId, out var nurseName);
            return new PatientRefDto(p.Id, p.Uhid, p.Name, p.IpNo, p.WardId, p.Ward.Name, p.Ward.Department.Name, o.DoctorName, o.DietitianName, nurseName);
        }).ToList();
    }

    private async Task ValidateOrderRequestAsync(PlaceOrderRequest req, CancellationToken ct)
    {
        if (!Enum.IsDefined(req.PatientType) || req.PatientType == 0)
            throw new AppException("Choose the patient type.");
        if (req.Days < 1)
            throw new AppException("Duration must be at least 1 day.");

        if (req.Mode == FeedingMode.Oral)
        {
            if (req.Division == null || string.IsNullOrWhiteSpace(req.DietName))
                throw new AppException("Choose the division and the diet type for an oral diet.");
            var ok = await _db.DietTypes.AnyAsync(d => d.Division == req.Division && d.Name == req.DietName, ct);
            if (!ok) throw new AppException($"'{req.DietName}' is not available in the {Labels.Division(req.Division)} division.");
        }
        else if (string.IsNullOrWhiteSpace(req.SubType))
        {
            throw new AppException(req.Mode == FeedingMode.Npo ? "Choose the reason for NPO." : "Choose the feeding type.");
        }
    }

    public async Task<FoodStatusDto> PlaceOrderAsync(PlaceOrderRequest req, CancellationToken ct)
    {
        var patient = await (await ScopedPatientsAsync(ct)).FirstOrDefaultAsync(p => p.Id == req.PatientId, ct)
                      ?? throw new AppException("Patient not found in your wards.", 404);

        await ValidateOrderRequestAsync(req, ct);

        // a new order replaces the current one and restarts the confirmation.
        // (one transaction + deactivate first, because only ONE active order per patient is allowed by a unique index)
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var previous = await _db.DietOrders.Where(o => o.IsActive && o.PatientId == patient.Id).ToListAsync(ct);
        foreach (var old in previous) old.IsActive = false;
        if (previous.Count > 0) await _db.SaveChangesAsync(ct);

        var order = new DietOrder
        {
            PatientId = patient.Id,
            OrderedByDoctorId = _me.Id,
            AssignedDietitianId = req.AssignedDietitianId,
            PatientType = req.PatientType,
            PlanningMode = req.PatientType is PatientType.Icu or PatientType.PostSurgery
                ? PlanningMode.DayByDay
                : PlanningMode.FullDuration,
            Mode = req.Mode,
            Division = req.Mode == FeedingMode.Oral ? req.Division : null,
            DietName = req.Mode == FeedingMode.Oral ? req.DietName : null,
            SubType = req.Mode == FeedingMode.Oral ? null : req.SubType,
            Days = Math.Clamp(req.Days, 1, 365),
            StartDate = OrderRules.Today(),
            ClinicalNotes = req.ClinicalNotes?.Trim() ?? "",
            FoodAllergy = req.FoodAllergy?.Trim() ?? "",
            DrugAllergy = req.DrugAllergy?.Trim() ?? "",
            Remarks = req.Remarks?.Trim() ?? "",
            IsActive = true
        };
        _db.DietOrders.Add(order);

        Notify.ToRole(_db, UserRole.Dietitian, "New diet order",
            $"{patient.Name} ({patient.Uhid}) · {Labels.Summary(order)}", "order", null, patient.WardId);
        if (req.AssignedDietitianId.HasValue)
            Notify.ToUser(_db, req.AssignedDietitianId.Value, "Diet order assigned to you", $"{patient.Name} ({patient.Uhid})", "order");

        await _audit.LogAsync("DoctorReview", $"{patient.Uhid}: {Labels.Summary(order)}", patient.Id, patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        order.PlanItems = new List<MealPlanItem>();
        order.Meals = new List<MealTracking>();
        if (order.AssignedDietitianId.HasValue)
            order.AssignedDietitian = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == order.AssignedDietitianId.Value, ct);
        return OrderMapper.ToFoodStatus(order, OrderRules.Today(), true);
    }

    public async Task<FoodStatusDto> UpdateOrderAsync(int orderId, PlaceOrderRequest req, CancellationToken ct)
    {
        var patient = await (await ScopedPatientsAsync(ct)).FirstOrDefaultAsync(p => p.Id == req.PatientId, ct)
                      ?? throw new AppException("Patient not found in your wards.", 404);

        var order = await _db.DietOrders
            .Include(o => o.PlanItems)
            .Include(o => o.Meals)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.IsActive && o.PatientId == patient.Id, ct)
            ?? throw new AppException("Active diet order not found.", 404);

        if (OrderMapper.IsChartStarted(order))
            throw new AppException("Dietitian has started the chart. This review can no longer be edited.");

        await ValidateOrderRequestAsync(req, ct);

        order.PatientType = req.PatientType;
        order.PlanningMode = req.PatientType is PatientType.Icu or PatientType.PostSurgery
            ? PlanningMode.DayByDay
            : PlanningMode.FullDuration;
        order.Mode = req.Mode;
        order.Division = req.Mode == FeedingMode.Oral ? req.Division : null;
        order.DietName = req.Mode == FeedingMode.Oral ? req.DietName : null;
        order.SubType = req.Mode == FeedingMode.Oral ? null : req.SubType;
        order.Days = Math.Clamp(req.Days, 1, 365);
        order.AssignedDietitianId = req.AssignedDietitianId;
        order.ClinicalNotes = req.ClinicalNotes?.Trim() ?? "";
        order.FoodAllergy = req.FoodAllergy?.Trim() ?? "";
        order.DrugAllergy = req.DrugAllergy?.Trim() ?? "";
        order.Remarks = req.Remarks?.Trim() ?? "";

        var msg = $"Doctor review updated for {patient.Name} ({patient.Uhid})";
        if (order.AssignedDietitianId.HasValue)
            Notify.ToUser(_db, order.AssignedDietitianId.Value, msg, Labels.Summary(order), "order", order.Id);
        else
            Notify.ToRole(_db, UserRole.Dietitian, msg, Labels.Summary(order), "order", order.Id, patient.WardId);

        await _audit.LogAsync("Doctor review edited", $"{patient.Uhid}: {Labels.Summary(order)}", patient.Id, patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);

        if (order.AssignedDietitianId.HasValue)
            order.AssignedDietitian = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == order.AssignedDietitianId.Value, ct);
        return OrderMapper.ToFoodStatus(order, OrderRules.Today(), true);
    }
}
