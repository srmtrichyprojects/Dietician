using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Patients;

public static class OrderMapper
{
    public static bool IsChartStarted(DietOrder o) =>
        o.ChartPrescribed || o.Frozen || o.PlanItems.Count > 0 ||
        (!string.IsNullOrWhiteSpace(o.AssessmentJson) && o.AssessmentJson.Trim() != "{}");

    /// <summary>Order must be loaded with PlanItems and Meals.</summary>
    public static FoodStatusDto ToFoodStatus(DietOrder o, DateOnly today, bool includeAllergies = false, bool hasPendingQuery = false)
    {
        var currentDay = OrderRules.CurrentDayNumber(o, today);
        var meals = o.Meals
            .OrderBy(m => m.Day).ThenBy(m => m.Slot)
            .Select(m => new MealStatusDto(
                m.Day, Labels.Slot(m.Slot), OrderRules.FoodFor(o, m.Day, m.Slot), m.Stage.ToString(),
                m.Stage >= MealStage.Delivered,
                m.Response == ConsumptionResponse.None ? null : Labels.Response(m.Response),
                m.Reason,
                m.SentToKitchenAtUtc ?? m.CreatedAt, OrderRules.MealLockAtUtc(o, m)))
            .ToList();

        var todaySlots = currentDay.HasValue
            ? OrderRules.SlotsForDay(o, currentDay.Value).Select(Labels.Slot).ToList()
            : new List<string>();

        return new FoodStatusDto(
            o.Id, o.PatientType.ToString(), o.PlanningMode.ToString(), o.CurrentVersion, o.Mode.ToString(), Labels.Mode(o.Mode), Labels.Summary(o),
            o.Division?.ToString(), o.DietName, o.SubType,
            o.Days, currentDay, OrderRules.PendingDayNumber(o, DateTime.UtcNow), OrderRules.DietitianStatus(o, today, hasPendingQuery), o.ChartPrescribed, IsChartStarted(o), o.Confirmation.ToString(),
            o.Frozen, o.NpoAcknowledged, o.DeclinedQueryId, o.ClinicalNotes,
            includeAllergies ? o.FoodAllergy : null,
            includeAllergies ? o.DrugAllergy : null,
            o.Remarks, o.AssignedDietitianId, o.AssignedDietitian?.FullName,
            todaySlots, meals);
    }
}
