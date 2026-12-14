namespace NutriCare.Application.Patients;

public record MealStatusDto(int Day, string Slot, string Food, string Stage, bool Delivered, string? Response, string? Reason);

public record FoodStatusDto(
    int OrderId, string PatientType, string PlanningMode, int CurrentVersion, string Mode, string ModeLabel, string Summary, string? Division, string? DietName, string? SubType,
    int Days, int? CurrentDay, int? PendingPlanDay, bool ChartPrescribed, bool ChartStarted, string Confirmation, bool Frozen, bool NpoAcknowledged,
    int? DeclinedQueryId, string ClinicalNotes, string Remarks, int? AssignedDietitianId, string? AssignedDietitianName,
    List<string> Slots, List<MealStatusDto> Meals);

public record PatientListItemDto(
    int Id, string Uhid, string IpNo, string Name, int Age, string Sex, int WardId, string Ward, string Department,
    string Bed, string Condition, DateOnly AdmittedOn, bool Prescribed, FoodStatusDto? Order);

public record PatientRefDto(int Id, string Uhid, string Name, string IpNo, int WardId, string Ward, string Department);

public record PlaceOrderRequest(
    int PatientId, NutriCare.Domain.Enums.PatientType PatientType, string? ClinicalNotes, NutriCare.Domain.Enums.FeedingMode Mode,
    NutriCare.Domain.Enums.CostCategory? Division, string? DietName, string? SubType,
    int Days, int? AssignedDietitianId, string? Remarks);
