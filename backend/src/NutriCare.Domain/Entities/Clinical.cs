using NutriCare.Domain.Common;
using NutriCare.Domain.Enums;

namespace NutriCare.Domain.Entities;

public class Patient : BaseEntity
{
    public string Uhid { get; set; } = "";       // "UHID-20241"  (shown as Patient ID)
    public string IpNo { get; set; } = "";       // "IP-2026-00481"
    public string Name { get; set; } = "";
    public int Age { get; set; }
    public DateOnly DateOfBirth { get; set; }
    public string Sex { get; set; } = "M";
    public int WardId { get; set; }
    public Ward Ward { get; set; } = null!;
    public int? BedId { get; set; }
    public Bed? BedEntity { get; set; }
    public string Bed { get; set; } = "";
    public string Condition { get; set; } = "";
    public DateOnly AdmittedOn { get; set; }
    public bool IsAdmitted { get; set; } = true;
    public string PasswordHash { get; set; } = "";
    public int FailedLoginAttempts { get; set; }
    public DateTime? LockoutEndUtc { get; set; }
    public DateTime? LastLoginUtc { get; set; }
    public ICollection<DietOrder> Orders { get; set; } = new List<DietOrder>();

    public string Initials
    {
        get
        {
            var parts = Name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            return parts.Length == 0 ? "?" : string.Concat(parts.Take(2).Select(p => char.ToUpperInvariant(p[0])));
        }
    }
}

/// <summary>Oral diet types offered per cost division.</summary>
public class DietType : BaseEntity
{
    public string Name { get; set; } = "";
    public CostCategory Division { get; set; }
}

/// <summary>Kitchen food catalogue entry (single food or combo, Food ID F001...).</summary>
public class FoodItem : BaseEntity
{
    public string Code { get; set; } = "";      // F001
    public string Name { get; set; } = "";
    public CostCategory CostCategory { get; set; }
    public decimal Price { get; set; }
    public int CaloriesPerUnit { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<FoodEntryItem> Items { get; set; } = new List<FoodEntryItem>();
    public ICollection<FoodItemDietType> DietTypes { get; set; } = new List<FoodItemDietType>();
}

public class FoodEntryItem
{
    public int Id { get; set; }
    public int FoodId { get; set; }
    public FoodItem Food { get; set; } = null!;
    public string ItemName { get; set; } = "";
    public decimal Quantity { get; set; }
    public string Unit { get; set; } = "g";
    public int SortOrder { get; set; }
}

public class FoodItemDietType
{
    public int FoodItemId { get; set; }
    public FoodItem FoodItem { get; set; } = null!;
    public string DietTypeName { get; set; } = "";
}

/// <summary>The doctor's diet order + dietitian chart + nurse confirmation, one row per prescription.</summary>
public class DietOrder : BaseEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int OrderedByDoctorId { get; set; }
    public AppUser OrderedByDoctor { get; set; } = null!;
    public int? AssignedDietitianId { get; set; }
    public AppUser? AssignedDietitian { get; set; }

    public PatientType PatientType { get; set; } = PatientType.InPatient;
    public PlanningMode PlanningMode { get; set; } = PlanningMode.FullDuration;
    public FeedingMode Mode { get; set; }
    public CostCategory? Division { get; set; }          // oral only
    public string? DietName { get; set; }                // oral only
    public string? SubType { get; set; }                 // PN/EF type, or NPO reason
    public int Days { get; set; } = 1;
    public DateOnly StartDate { get; set; }              // Day 1; "today" day number is derived from this
    public string ClinicalNotes { get; set; } = "";
    public string FoodAllergy { get; set; } = "";
    public string DrugAllergy { get; set; } = "";
    public string Remarks { get; set; } = "";

    // workflow state
    public bool ChartPrescribed { get; set; }
    public ConfirmationStatus Confirmation { get; set; } = ConfirmationStatus.NotApplicable;
    public bool Frozen { get; set; }
    public DateTime? FrozenAtUtc { get; set; }
    public bool NpoAcknowledged { get; set; }
    public int? DeclinedQueryId { get; set; }
    public bool IsActive { get; set; } = true;           // only one active order per patient
    public int CurrentVersion { get; set; } = 1;
    public DateOnly? LastTodayReminderDate { get; set; }
    public DateOnly? LastTomorrowReminderDate { get; set; }

    /// <summary>Dietitian's nutritional assessment (stored as jsonb).</summary>
    public string AssessmentJson { get; set; } = "{}";

    public ICollection<MealPlanItem> PlanItems { get; set; } = new List<MealPlanItem>();
    public ICollection<MealTracking> Meals { get; set; } = new List<MealTracking>();
    public ICollection<PlanVersion> Versions { get; set; } = new List<PlanVersion>();
}

public class PlanVersion : BaseEntity
{
    public int DietOrderId { get; set; }
    public DietOrder DietOrder { get; set; } = null!;
    public int VersionNumber { get; set; }
    public int RevisedByUserId { get; set; }
    public AppUser RevisedBy { get; set; } = null!;
    public DateTime RevisedAtUtc { get; set; } = DateTime.UtcNow;
    public string SnapshotJson { get; set; } = "[]";
    public string ChangedSlots { get; set; } = "";
}

/// <summary>What the dietitian planned for one slot (stores snapshot at save time).</summary>
public class MealPlanItem : BaseEntity
{
    public int DietOrderId { get; set; }
    public DietOrder DietOrder { get; set; } = null!;
    public int DayNumber { get; set; } = 1;
    public MealSlot Slot { get; set; }
    public int? FoodItemId { get; set; }
    public FoodItem? FoodItem { get; set; }
    public string FoodCode { get; set; } = "";
    public string FoodName { get; set; } = "";
    public string ItemsSummary { get; set; } = "";
    public string CostCategory { get; set; } = "";
    public decimal Price { get; set; }
    public decimal Quantity { get; set; }
    public string Unit { get; set; } = "";
    public int Calories { get; set; }
    public string Instruction { get; set; } = "";
    /// <summary>Added or changed by a revision after the meal was sent to the kitchen (kitchen highlights this item).</summary>
    public bool IsRevisedItem { get; set; }
}

public class DispatchReport : BaseEntity
{
    public int WardId { get; set; }
    public Ward Ward { get; set; } = null!;
    public int DispatchedById { get; set; }
    public AppUser DispatchedBy { get; set; } = null!;
    public DateTime? AcknowledgedAtUtc { get; set; }
    public int? AcknowledgedByUserId { get; set; }
    public AppUser? AcknowledgedBy { get; set; }
    public ICollection<MealTracking> Meals { get; set; } = new List<MealTracking>();
}

/// <summary>One meal (order + day + slot) travelling kitchen -> ward -> patient.</summary>
public class MealTracking : BaseEntity
{
    public int DietOrderId { get; set; }
    public DietOrder DietOrder { get; set; } = null!;
    public int Day { get; set; }
    public MealSlot Slot { get; set; }
    public MealStage Stage { get; set; } = MealStage.Pending;
    public DateTime? PreparedAtUtc { get; set; }
    public DateTime? DispatchedAtUtc { get; set; }
    public DateTime? DeliveredAtUtc { get; set; }
    public DateTime? ReceivedAtUtc { get; set; }
    /// <summary>When this meal was released to the kitchen. The dietitian can edit it for 10 minutes after this moment.
    /// Day-by-day: freeze / "Save day" time. Full duration: the later of the freeze time and the start of that date.</summary>
    public DateTime? SentToKitchenAtUtc { get; set; }
    public int? ReceivedById { get; set; }              // ward nurse who signed for the delivery
    public AppUser? ReceivedBy { get; set; }
    public int? DispatchReportId { get; set; }
    public DispatchReport? DispatchReport { get; set; }
    public bool IsRevised { get; set; }
    public ConsumptionResponse Response { get; set; } = ConsumptionResponse.None;
    public string? Reason { get; set; }
    public DateTime? ReportedAtUtc { get; set; }
}

public class MealFeedback : BaseEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int OrderId { get; set; }
    public DietOrder Order { get; set; } = null!;
    public int DayNumber { get; set; }
    public MealSlot MealSlot { get; set; }
    public FeedbackRating Rating { get; set; }
    public string? Comment { get; set; }
    public int SubmittedByNurseId { get; set; }
    public AppUser SubmittedByNurse { get; set; } = null!;
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Query : BaseEntity
{
    /// <summary>One chat thread per patient and pair of roles. Transport ward queries have no patient (WardId is set instead).</summary>
    public int? PatientId { get; set; }
    public Patient? Patient { get; set; }
    public int? WardId { get; set; }
    public Ward? Ward { get; set; }
    public int CreatedById { get; set; }
    public AppUser CreatedBy { get; set; } = null!;
    public DateTime LastActivityAt { get; set; } = DateTime.UtcNow;
    /// <summary>The person who asked last (FromRole) and the one whose reply is awaited (ToRole).</summary>
    public UserRole FromRole { get; set; }
    public UserRole ToRole { get; set; }
    public string Text { get; set; } = "";
    /// <summary>Short subject typed when the query is raised (shown in the tables).</summary>
    public string? Subject { get; set; }
    public QueryStatus Status { get; set; } = QueryStatus.Pending;
    public int? ResolvedById { get; set; }
    public AppUser? ResolvedBy { get; set; }
    public DateTime? ResolvedAtUtc { get; set; }
    public ICollection<QueryMessage> Messages { get; set; } = new List<QueryMessage>();
}

public class QueryMessage : BaseEntity
{
    public int QueryId { get; set; }
    public Query Query { get; set; } = null!;
    public int SenderId { get; set; }
    public AppUser Sender { get; set; } = null!;
    public UserRole SenderRole { get; set; }
    public string Text { get; set; } = "";
}

public class LabTest : BaseEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public string TestName { get; set; } = "";
    public string? Instruction { get; set; }
    public LabTestPriority Priority { get; set; } = LabTestPriority.Low;
    public int OrderNo { get; set; }
    /// <summary>Readable unique order number: ORD-ddMMyy-&lt;UHID digits&gt;-&lt;counter of that patient's orders that day&gt; (IST date of RequestedAtUtc).</summary>
    public string OrderCode { get; set; } = "";
    public bool IsMandatory { get; set; }
    public int SortOrder { get; set; }
    public LabTestStatus Status { get; set; } = LabTestStatus.Pending;
    public int RequestedByDoctorId { get; set; }
    public AppUser RequestedByDoctor { get; set; } = null!;
    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReportedAtUtc { get; set; }
    public int? ReportedByUserId { get; set; }
    public AppUser? ReportedByUser { get; set; }
    public ICollection<LabTestReportFile> ReportFiles { get; set; } = new List<LabTestReportFile>();
}

/// <summary>A dietitian has opened a reported lab test (clears the red "New" badge for that user).</summary>
public class LabTestView : BaseEntity
{
    public int LabTestId { get; set; }
    public LabTest LabTest { get; set; } = null!;
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public DateTime SeenAtUtc { get; set; } = DateTime.UtcNow;
}

public class LabTestReportFile : BaseEntity
{
    public int LabTestId { get; set; }
    public LabTest LabTest { get; set; } = null!;
    public string FileName { get; set; } = "";
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public string? StoragePath { get; set; }
    public byte[]? Content { get; set; }
    public DateTime UploadedAtUtc { get; set; } = DateTime.UtcNow;
    public int? UploadedByUserId { get; set; }
    public AppUser? UploadedByUser { get; set; }
}

/// <summary>Kitchen asked the dietitian for a sensory check of a meal session on a date.</summary>
public class SensoryRequest : BaseEntity
{
    public DateOnly Date { get; set; }
    public MealSlot Slot { get; set; }
    public int RequestedByUserId { get; set; }
    public AppUser RequestedBy { get; set; } = null!;
    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>The dietitian's sensory observation of one food of a meal session on a date.</summary>
public class SensoryObservation : BaseEntity
{
    public DateOnly Date { get; set; }
    public MealSlot Slot { get; set; }
    public string FoodCode { get; set; } = "";
    public string FoodName { get; set; } = "";
    public string Observation { get; set; } = "";
    public int ObservedByUserId { get; set; }
    public AppUser ObservedBy { get; set; } = null!;
    public DateTime ObservedAtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>Dietitian approval of a prepared Oral meal session on a date before kitchen dispatch.</summary>
public class SensoryApproval : BaseEntity
{
    public DateOnly Date { get; set; }
    public MealSlot Slot { get; set; }
    public int ApprovedByUserId { get; set; }
    public AppUser ApprovedBy { get; set; } = null!;
    public DateTime ApprovedAtUtc { get; set; } = DateTime.UtcNow;
}
