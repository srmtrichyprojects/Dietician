using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Sensory;

public record SensoryFoodDto(int SNo, string FoodCode, string FoodName, string Observation);
public record SensoryMealDto(string SlotKey, string Slot, bool KitchenPrepared, bool Approved, DateTime? ApprovedAtUtc, List<SensoryFoodDto> Foods);
public record SensoryDayDto(DateOnly Date, bool Editable, string? ObservedBy, List<SensoryMealDto> Meals);
public record SensoryFoodInput(string FoodCode, string FoodName, string? Observation);
public record SaveSensoryRequest(MealSlot Slot, List<SensoryFoodInput> Items);
public record ApproveSensoryRequest(MealSlot Slot);

public interface ISensoryService
{
    Task<SensoryDayDto> GetAsync(DateOnly? date, CancellationToken ct);              // Dietitian: all Oral meal slots; Kitchen: prepared Oral slots only
    Task SaveAsync(SaveSensoryRequest req, CancellationToken ct);                    // Dietitian: today only (until the day ends, IST)
    Task ApproveAsync(ApproveSensoryRequest req, CancellationToken ct);              // Dietitian: approve prepared Oral meal slot for dispatch today
}

public class SensoryService : ISensoryService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    public SensoryService(IAppDbContext db, ICurrentUser me) { _db = db; _me = me; }

    public async Task<SensoryDayDto> GetAsync(DateOnly? date, CancellationToken ct)
    {
        var today = OrderRules.Today();
        var d = date ?? today;
        var kitchen = _me.Role == UserRole.Kitchen;

        // Oral meals scheduled on that date (Parenteral/Enteral excluded from sensory)
        var meals = (await _db.MealTrackings
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems).ThenInclude(i => i.FoodItem)
            .Where(m => m.DietOrder.Mode == FeedingMode.Oral && (m.DietOrder.IsActive || m.PreparedAtUtc != null))
            .ToListAsync(ct))
            .Where(m => m.DietOrder.StartDate.AddDays(m.Day - 1) == d)
            .ToList();

        var approvals = await _db.SensoryApprovals.Where(a => a.Date == d).ToListAsync(ct);
        var obs = await _db.SensoryObservations.Include(o => o.ObservedBy).Where(o => o.Date == d).ToListAsync(ct);

        var result = new List<SensoryMealDto>();
        foreach (var slot in Enum.GetValues<MealSlot>().OrderBy(s => (int)s))
        {
            var slotMeals = meals.Where(m => m.Slot == slot).ToList();
            var foods = slotMeals
                .SelectMany(m => m.DietOrder.PlanItems.Where(i => i.DayNumber == m.Day && i.Slot == m.Slot))
                .Select(i => (Code: !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : (i.FoodItem?.Code ?? "-"), Name: i.FoodName))
                .Distinct().OrderBy(x => x.Code).ThenBy(x => x.Name).ToList();
            if (foods.Count == 0) continue;

            var kitchenPrepared = slotMeals.Any(m => m.Stage >= MealStage.Prepared);
            if (kitchen && !kitchenPrepared) continue;

            var approval = approvals.FirstOrDefault(a => a.Slot == slot);
            var rows = !kitchen && !kitchenPrepared
                ? new List<SensoryFoodDto>()
                : foods.Select((f, i) => new SensoryFoodDto(i + 1, f.Code, f.Name,
                    obs.FirstOrDefault(o => o.Slot == slot && o.FoodCode == f.Code && o.FoodName == f.Name)?.Observation ?? "")).ToList();
            result.Add(new SensoryMealDto(slot.ToString(), Labels.Slot(slot), kitchenPrepared, approval != null, approval?.ApprovedAtUtc, rows));
        }
        var by = obs.OrderByDescending(o => o.ObservedAtUtc).FirstOrDefault()?.ObservedBy?.FullName;
        return new SensoryDayDto(d, d == today, by, result);
    }

    public async Task SaveAsync(SaveSensoryRequest req, CancellationToken ct)
    {
        var d = OrderRules.Today();     // observations can be given only until the day ends (IST)
        var allowed = (await GetAsync(d, ct)).Meals.FirstOrDefault(m => m.SlotKey == req.Slot.ToString())
            ?? throw new AppException("There are no foods for this meal today.");
        if (!allowed.KitchenPrepared)
            throw new AppException("The Kitchen has not marked this meal as prepared yet.");
        var valid = allowed.Foods.Select(f => (f.FoodCode, f.FoodName)).ToHashSet();
        var existing = await _db.SensoryObservations.Where(o => o.Date == d && o.Slot == req.Slot).ToListAsync(ct);
        foreach (var it in req.Items)
        {
            if (!valid.Contains((it.FoodCode, it.FoodName))) continue;
            var text = (it.Observation ?? "").Trim();
            if (text.Length > 1000) throw new AppException("An observation can have at most 1000 characters.");
            var row = existing.FirstOrDefault(o => o.FoodCode == it.FoodCode && o.FoodName == it.FoodName);
            if (row == null)
            {
                if (text.Length == 0) continue;
                _db.SensoryObservations.Add(new SensoryObservation { Date = d, Slot = req.Slot, FoodCode = it.FoodCode, FoodName = it.FoodName, Observation = text, ObservedByUserId = _me.Id });
            }
            else { row.Observation = text; row.ObservedByUserId = _me.Id; row.ObservedAtUtc = DateTime.UtcNow; }
        }
        await _db.SaveChangesAsync(ct);
    }

    public async Task ApproveAsync(ApproveSensoryRequest req, CancellationToken ct)
    {
        var d = OrderRules.Today();
        var slotMeals = (await _db.MealTrackings
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems)
            .Where(m => m.DietOrder.Mode == FeedingMode.Oral && m.Slot == req.Slot && (m.DietOrder.IsActive || m.PreparedAtUtc != null))
            .ToListAsync(ct))
            .Where(m => m.DietOrder.StartDate.AddDays(m.Day - 1) == d)
            .ToList();

        var hasOralFoods = slotMeals.Any(m => m.DietOrder.PlanItems.Any(i => i.DayNumber == m.Day && i.Slot == m.Slot));
        if (!hasOralFoods)
            throw new AppException($"There are no oral foods for {Labels.Slot(req.Slot)} today.");

        if (!slotMeals.Any(m => m.Stage >= MealStage.Prepared))
            throw new AppException($"Kitchen has not marked {Labels.Slot(req.Slot)} as prepared yet.");

        if (await _db.SensoryApprovals.AnyAsync(a => a.Date == d && a.Slot == req.Slot, ct))
            return;

        _db.SensoryApprovals.Add(new SensoryApproval { Date = d, Slot = req.Slot, ApprovedByUserId = _me.Id });
        await _db.SaveChangesAsync(ct);
    }
}
