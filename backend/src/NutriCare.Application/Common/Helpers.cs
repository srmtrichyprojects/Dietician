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

    /// <summary>
    /// Dynamic Dietitian workflow status for today's calendar date:
    /// Pending / Sent to nurse / Yet to freeze / Queried / Freezed.
    /// </summary>
    public static string DietitianStatus(DietOrder o, DateOnly today, bool hasPendingQuery = false)
    {
        if (!o.ChartPrescribed) return "Pending";
        if (o.Mode == FeedingMode.Oral && o.Confirmation == ConfirmationStatus.Declined && !o.Frozen && hasPendingQuery) return "Queried";
        if (o.PlanningMode == PlanningMode.DayByDay && o.Mode != FeedingMode.Npo)
        {
            if (o.Frozen)
            {
                var dayN = Math.Clamp(today.DayNumber - o.StartDate.DayNumber + 1, 1, Math.Max(1, o.Days));
                return o.PlanItems.Any(i => i.DayNumber == dayN) ? "Freezed" : "Pending";
            }
            if (o.Mode == FeedingMode.Oral && o.Confirmation == ConfirmationStatus.Pending) return "Sent to nurse";
            return "Yet to freeze";
        }
        if (o.Frozen) return "Freezed";
        if (o.Mode == FeedingMode.Oral && o.Confirmation == ConfirmationStatus.Pending) return "Sent to nurse";
        if (o.Mode == FeedingMode.Npo) return "Sent to nurse";
        return "Yet to freeze";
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

    // ───────── Dietitian edit window (10 minutes after a meal is sent to the kitchen) ─────────
    public const int EditWindowMinutes = 10;

    /// <summary>00:00 IST of a calendar date, expressed in UTC.</summary>
    public static DateTime IstDayStartUtc(DateOnly d) => DateTime.SpecifyKind(d.ToDateTime(TimeOnly.MinValue).AddHours(-5.5), DateTimeKind.Utc);

    /// <summary>The moment a (day, slot) meal is released to the kitchen: the later of "now / freeze time" and the start of its date.</summary>
    public static DateTime ReleaseTimeUtc(DietOrder o, int day, DateTime sentAtUtc)
    {
        var start = IstDayStartUtc(o.StartDate.AddDays(day - 1));
        return sentAtUtc > start ? sentAtUtc : start;
    }

    public static DateTime? MealLockAtUtc(MealTracking m)
    {
        var sent = m.SentToKitchenAtUtc ?? m.CreatedAt;
        return sent.AddMinutes(EditWindowMinutes);
    }

    /// <summary>True when the dietitian can no longer edit this meal: already dispatched, or more than 10 minutes since it was sent to the kitchen.</summary>
    public static bool IsMealLocked(MealTracking? m, DateTime utcNow) =>
        m != null && (m.Stage >= MealStage.Dispatched || utcNow > MealLockAtUtc(m)!.Value);

    public static bool IsIcuOrPostSurgery(DietOrder o) => o.PatientType is PatientType.Icu or PatientType.PostSurgery;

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
