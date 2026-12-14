using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;
using NutriCare.Infrastructure.Persistence;

namespace NutriCare.Infrastructure.Services;

/// <summary>Checks active Day-by-day orders and queues dietitian notifications when today's or (after 6 pm) tomorrow's plan is missing.</summary>
public static class DayByDayReminderChecker
{
    public static async Task CheckAndSendAsync(AppDbContext db, DateTime utcNow, CancellationToken ct)
    {
        var nowIst = utcNow.AddHours(5.5);
        var today = DateOnly.FromDateTime(nowIst);
        var tomorrow = today.AddDays(1);

        var orders = await db.DietOrders
            .Include(o => o.Patient)
            .Include(o => o.PlanItems)
            .Where(o => o.IsActive && o.Mode != FeedingMode.Npo && o.PlanningMode == PlanningMode.DayByDay)
            .ToListAsync(ct);

        var dirty = false;
        foreach (var o in orders)
        {
            var todayDay = OrderRules.CurrentDayNumber(o, today);
            if (todayDay.HasValue && !o.PlanItems.Any(i => i.DayNumber == todayDay.Value) && o.LastTodayReminderDate != today)
            {
                SendDietitianReminder(db, o, todayDay.Value);
                o.LastTodayReminderDate = today;
                dirty = true;
            }

            if (nowIst.Hour >= 18)
            {
                var tomorrowDay = OrderRules.CurrentDayNumber(o, tomorrow);
                if (tomorrowDay.HasValue && !o.PlanItems.Any(i => i.DayNumber == tomorrowDay.Value) && o.LastTomorrowReminderDate != today)
                {
                    SendDietitianReminder(db, o, tomorrowDay.Value);
                    o.LastTomorrowReminderDate = today;
                    dirty = true;
                }
            }
        }

        if (dirty) await db.SaveChangesAsync(ct);
    }

    private static void SendDietitianReminder(AppDbContext db, DietOrder o, int dayNumber)
    {
        var title = $"Day {dayNumber} diet plan pending for {o.Patient.Name} ({o.Patient.Uhid})";
        var body = Labels.Summary(o);
        if (o.AssignedDietitianId.HasValue)
            Notify.ToUser(db, o.AssignedDietitianId.Value, title, body, "order", o.Id);
        else
            Notify.ToRole(db, UserRole.Dietitian, title, body, "order", o.Id);
    }
}
