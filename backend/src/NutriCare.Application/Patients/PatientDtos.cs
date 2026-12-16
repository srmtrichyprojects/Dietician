using System.Text.Json.Serialization;

namespace NutriCare.Application.Patients;

/// <summary>SentToKitchenAtUtc / LockedAtUtc: the dietitian can edit the meal until LockedAtUtc (10 minutes after it was sent to the kitchen).</summary>
public record MealStatusDto(int Day, string Slot, string Food, string Stage, bool Delivered, string? Response, string? Reason, DateTime? SentToKitchenAtUtc = null, DateTime? LockedAtUtc = null);

public record FoodStatusDto(
    int OrderId, string PatientType, string PlanningMode, int CurrentVersion, string Mode, string ModeLabel, string Summary, string? Division, string? DietName, string? SubType,
    int Days, int? CurrentDay, int? PendingPlanDay, string Status, bool ChartPrescribed, bool ChartStarted, string Confirmation, bool Frozen, bool NpoAcknowledged,
    int? DeclinedQueryId, string ClinicalNotes,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? FoodAllergy,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? DrugAllergy,
    string Remarks, int? AssignedDietitianId, string? AssignedDietitianName,
    List<string> Slots, List<MealStatusDto> Meals);

public record PatientListItemDto(
    int Id, string Uhid, string IpNo, string Name, int Age, string Sex, int WardId, string Ward, string Department,
    string Bed, string Condition, DateOnly AdmittedOn, bool Prescribed, FoodStatusDto? Order);

public record PatientRefDto(int Id, string Uhid, string Name, string IpNo, int WardId, string Ward, string Department, string? DoctorName, string? DietitianName, string? NurseName);

public record PlaceOrderRequest(
    int PatientId, NutriCare.Domain.Enums.PatientType PatientType, string? ClinicalNotes, string? FoodAllergy, string? DrugAllergy,
    NutriCare.Domain.Enums.FeedingMode Mode, NutriCare.Domain.Enums.CostCategory? Division, string? DietName, string? SubType,
    int Days, int? AssignedDietitianId, string? Remarks);
