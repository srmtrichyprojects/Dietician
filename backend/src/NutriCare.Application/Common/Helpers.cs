using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Common;

public static class Labels
{
    public static string Slot(MealSlot s) => s switch
    {
        MealSlot.EarlyMorning => "Early Morning",
        MealSlot.Breakfast => "Breakfast",
        MealSlot.MidMorning => "Mid-Morning",
        MealSlot.Lunch => "Lunch",
        MealSlot.EveningSnack => "Evening Snack",
        MealSlot.Dinner => "Dinner",
        MealSlot.Bedtime => "Bedtime",
        _ => s.ToString()
    };

    public static string Mode(FeedingMode m) => m switch
    {
        FeedingMode.Oral => "Oral Diet",
        FeedingMode.Parenteral => "Parenteral Nutrition",
        FeedingMode.Enteral => "Enteral Feeding",
        _ => "NPO"
    };

    public static string PatientType(Domain.Enums.PatientType t) => t switch
    {
        Domain.Enums.PatientType.Icu => "ICU",
        Domain.Enums.PatientType.PostSurgery => "Post Surgery",
        _ => "In-Patient"
    };

    public static string Division(CostCategory? c) => c switch
    {
        CostCategory.Free => "Free of cost",
        CostCategory.Payable => "Payable",
        CostCategory.Subsidized => "Subsidized",
        _ => ""
    };

    public static string Response(ConsumptionResponse r) => r switch
    {
        ConsumptionResponse.Fully => "Fully consumed",
        ConsumptionResponse.Partially => "Partially consumed",
        ConsumptionResponse.NotConsumed => "Not consumed",
        _ => ""
    };

    public static string Summary(DietOrder o) => o.Mode switch
    {
        FeedingMode.Oral => $"Oral Diet → {Division(o.Division)} → {o.DietName}",
        FeedingMode.Parenteral => $"Parenteral Nutrition → {o.SubType}",
        FeedingMode.Enteral => $"Enteral Feeding → {o.SubType}",
        _ => $"NPO — {o.SubType}"
    };

    public static string Bed(string bed)
    {
        var s = (bed ?? "").Trim();
        var dash = s.IndexOf('-');
        if (dash >= 0) s = s[(dash + 1)..];
        return int.TryParse(s, out var n) ? n.ToString() : s;
    }

    public static string FoodItemsSummary(IEnumerable<FoodEntryItem> items) =>
        string.Join(", ", items.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i =>
        {
            var q = i.Quantity == decimal.Truncate(i.Quantity)
                ? decimal.ToInt64(i.Quantity).ToString()
                : i.Quantity.ToString("0.##");
            return $"{i.ItemName} × {q} {i.Unit}";
        }));
}

public static class OrderRules
{
    public static DateOnly Today() => DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5.5)); // IST

    /// <summary>Current day number of an order (1..Days), or null when today is outside the order's duration.</summary>
    public static int? CurrentDayNumber(DietOrder o, DateOnly today)
    {
        var d = today.DayNumber - o.StartDate.DayNumber + 1;
        return d >= 1 && d <= Math.Max(1, o.Days) ? d : null;
    }

    /// <summary>For active non-NPO DayByDay orders, returns today's missing day number or (after 6 pm IST) tomorrow's missing day number.</summary>
    public static int? PendingDayNumber(DietOrder o, DateTime utcNow)
    {
        if (!o.IsActive || o.Mode == FeedingMode.Npo || o.PlanningMode != PlanningMode.DayByDay) return null;
        var nowIst = utcNow.AddHours(5.5);
        var today = DateOnly.FromDateTime(nowIst);
        var cur = CurrentDayNumber(o, today);
        if (cur.HasValue && !o.PlanItems.Any(i => i.DayNumber == cur.Value))
            return cur.Value;
        if (nowIst.Hour >= 18)
        {
            var tom = CurrentDayNumber(o, today.AddDays(1));
            if (tom.HasValue && !o.PlanItems.Any(i => i.DayNumber == tom.Value))
                return tom.Value;
        }
        return null;
    }

    /// <summary>What the dietitian provides for a specific day and slot.</summary>
    public static string FoodFor(DietOrder o, int day, MealSlot slot)
    {
        if (o.Mode == FeedingMode.Npo) return "NPO";
        var names = o.PlanItems.Where(i => i.DayNumber == day && i.Slot == slot).Select(i => i.FoodName).ToList();
        if (names.Count > 0) return string.Join(", ", names);
        return o.Mode == FeedingMode.Oral ? (o.DietName ?? "") : (o.SubType ?? "");
    }

    public static List<MealSlot> SlotsForDay(DietOrder o, int day) =>
        o.PlanItems.Where(i => i.DayNumber == day).Select(i => i.Slot).Distinct().OrderBy(s => s).ToList();

    public static List<MealSlot> Slots(DietOrder o) =>
        o.PlanItems.Select(i => i.Slot).Distinct().OrderBy(s => s).ToList();
}
