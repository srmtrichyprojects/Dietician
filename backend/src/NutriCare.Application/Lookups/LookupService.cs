using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Auth;
using NutriCare.Application.Common;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Lookups;

public record DietitianDto(int Id, string Name);
public record LookupsDto(
    List<WardDto> Wards, List<string> Departments, Dictionary<string, List<string>> Diets,
    List<DietitianDto> Dietitians, List<string> Slots);

public record FoodSubItemDto(string ItemName, decimal Quantity, string Unit, int SortOrder);

public record FoodDto(
    int Id, string Code, string Name, decimal Price, string CostCategory,
    int CaloriesPerUnit, string ItemsSummary, List<FoodSubItemDto> Items, List<string> DietTypes);

public interface ILookupService
{
    Task<LookupsDto> GetAsync(CancellationToken ct);
    Task<List<FoodDto>> FoodsAsync(string? dietType, string? costCategory, CancellationToken ct);
}

public class LookupService : ILookupService
{
    private readonly IAppDbContext _db;
    public LookupService(IAppDbContext db) { _db = db; }

    public async Task<LookupsDto> GetAsync(CancellationToken ct)
    {
        var wards = await _db.Wards.Include(w => w.Department).OrderBy(w => w.Id)
            .Select(w => new WardDto(w.Id, w.Name, w.Department.Name)).ToListAsync(ct);
        var depts = await _db.Departments.OrderBy(d => d.Id).Select(d => d.Name).ToListAsync(ct);
        var diets = await _db.DietTypes.OrderBy(d => d.Id).ToListAsync(ct);
        var dict = new Dictionary<string, List<string>>();
        foreach (var div in Enum.GetValues<CostCategory>())
            dict[div.ToString()] = diets.Where(d => d.Division == div).Select(d => d.Name).ToList();
        var dietitians = await _db.Users.Where(u => u.Role == UserRole.Dietitian && u.IsActive)
            .OrderBy(u => u.FullName).Select(u => new DietitianDto(u.Id, u.FullName)).ToListAsync(ct);
        var slots = Enum.GetValues<MealSlot>().Select(Labels.Slot).ToList();
        return new LookupsDto(wards, depts, dict, dietitians, slots);
    }

    public async Task<List<FoodDto>> FoodsAsync(string? dietType, string? costCategory, CancellationToken ct)
    {
        var q = _db.FoodItems.AsNoTracking()
            .Include(f => f.Items)
            .Include(f => f.DietTypes)
            .Where(f => f.IsActive);

        if (!string.IsNullOrWhiteSpace(dietType))
        {
            var dt = dietType.Trim().ToLower();
            q = q.Where(f => f.DietTypes.Any(d => d.DietTypeName.ToLower() == dt));
        }

        var catRaw = (costCategory ?? "").Trim();
        if (string.Equals(catRaw, "Free of cost", StringComparison.OrdinalIgnoreCase)) catRaw = "Free";
        if (Enum.TryParse<CostCategory>(catRaw, true, out var reqCat))
            q = q.Where(f => f.CostCategory == reqCat);

        var list = await q.OrderBy(f => f.Code).ToListAsync(ct);
        return list.Select(f => new FoodDto(
            f.Id, f.Code, f.Name,
            f.CostCategory == CostCategory.Free ? 0m : f.Price,
            f.CostCategory.ToString(),
            f.CaloriesPerUnit,
            Labels.FoodItemsSummary(f.Items),
            f.Items.OrderBy(i => i.SortOrder).ThenBy(i => i.Id)
                .Select(i => new FoodSubItemDto(i.ItemName, i.Quantity, i.Unit, i.SortOrder)).ToList(),
            f.DietTypes.Select(d => d.DietTypeName).OrderBy(x => x).ToList())).ToList();
    }
}
