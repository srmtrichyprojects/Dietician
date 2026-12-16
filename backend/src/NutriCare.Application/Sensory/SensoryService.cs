using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Sensory;

public record SensoryFoodDto(int SNo, string FoodCode, string FoodName, string Observation);
public record SensoryMealDto(string SlotKey, string Slot, bool Requested, DateTime? RequestedAtUtc, List<SensoryFoodDto> Foods);
public record SensoryDayDto(DateOnly Date, bool Editable, string? ObservedBy, List<SensoryMealDto> Meals);
public record SensoryFoodInput(string FoodCode, string FoodName, string? Observation);
public record SaveSensoryRequest(MealSlot Slot, List<SensoryFoodInput> Items);
public record RequestSensoryRequest(MealSlot Slot);

public interface ISensoryService
{
    Task<SensoryDayDto> GetAsync(DateOnly? date, CancellationToken ct);              // Dietitian: every meal; Kitchen: requested meals only
    Task SaveAsync(SaveSensoryRequest req, CancellationToken ct);                    // Dietitian: today only (until the day ends, IST)
    Task RequestAsync(RequestSensoryRequest req, CancellationToken ct);              // Kitchen: ask for a sensory check of today's meal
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

        // foods of every meal served on that date (de-duplicated across patients)
        var meals = await _db.MealTrackings
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems).ThenInclude(i => i.FoodItem)
            .Where(m => m.DietOrder.Mode == FeedingMode.Oral && (m.DietOrder.IsActive || m.PreparedAtUtc != null)).ToListAsync(ct);
        var foodsBySlot = meals
            .Where(m => m.DietOrder.StartDate.AddDays(m.Day - 1) == d)
            .GroupBy(m => m.Slot)
            .ToDictionary(g => g.Key, g => g
                .SelectMany(m => m.DietOrder.PlanItems.Where(i => i.DayNumber == m.Day && i.Slot == m.Slot))
                .Select(i => (Code: !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : (i.FoodItem?.Code ?? "-"), Name: i.FoodName))
                .Distinct().OrderBy(x => x.Code).ThenBy(x => x.Name).ToList());

        var requests = await _db.SensoryRequests.Where(r => r.Date == d).ToListAsync(ct);
        var obs = await _db.SensoryObservations.Include(o => o.ObservedBy).Where(o => o.Date == d).ToListAsync(ct);

        var result = new List<SensoryMealDto>();
        foreach (var slot in Enum.GetValues<MealSlot>().OrderBy(s => (int)s))
        {
            var req = requests.FirstOrDefault(r => r.Slot == slot);
            if (kitchen && req == null) continue;
            if (!foodsBySlot.TryGetValue(slot, out var foods)) foods = new();
            if (foods.Count == 0 && req == null) continue;
            var rows = foods.Select((f, i) => new SensoryFoodDto(i + 1, f.Code, f.Name,
                obs.FirstOrDefault(o => o.Slot == slot && o.FoodCode == f.Code && o.FoodName == f.Name)?.Observation ?? "")).ToList();
            result.Add(new SensoryMealDto(slot.ToString(), Labels.Slot(slot), req != null, req?.RequestedAtUtc, rows));
        }
        var by = obs.OrderByDescending(o => o.ObservedAtUtc).FirstOrDefault()?.ObservedBy?.FullName;
        return new SensoryDayDto(d, d == today, by, result);
    }

    public async Task SaveAsync(SaveSensoryRequest req, CancellationToken ct)
    {
        var d = OrderRules.Today();     // observations can be given only until the day ends (IST)
        var allowed = (await GetAsync(d, ct)).Meals.FirstOrDefault(m => m.SlotKey == req.Slot.ToString())
            ?? throw new AppException("There are no foods for this meal today.");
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

    public async Task RequestAsync(RequestSensoryRequest req, CancellationToken ct)
    {
        var d = OrderRules.Today();
        var meals = await _db.MealTrackings
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems)
            .Where(m => m.DietOrder.Mode == FeedingMode.Oral && m.Slot == req.Slot && (m.DietOrder.IsActive || m.PreparedAtUtc != null))
            .ToListAsync(ct);
        var hasFoods = meals.Any(m => m.DietOrder.StartDate.AddDays(m.Day - 1) == d
            && m.DietOrder.PlanItems.Any(i => i.DayNumber == m.Day && i.Slot == m.Slot));
        if (!hasFoods)
            throw new AppException($"There are no foods for {Labels.Slot(req.Slot)} today.");
        if (await _db.SensoryRequests.AnyAsync(r => r.Date == d && r.Slot == req.Slot, ct)) return;
        _db.SensoryRequests.Add(new SensoryRequest { Date = d, Slot = req.Slot, RequestedByUserId = _me.Id });
        _db.Notifications.Add(new Notification { Role = UserRole.Dietitian, Title = "Sensory check requested", Body = $"Kitchen requested a sensory check for {Labels.Slot(req.Slot)}.", Kind = "info" });
        await _db.SaveChangesAsync(ct);
    }
}
