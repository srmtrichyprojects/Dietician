using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Common;

/// <summary>Application's view of the database. Implemented by Infrastructure (EF Core + PostgreSQL).</summary>
public interface IAppDbContext
{
    DbSet<Department> Departments { get; }
    DbSet<Ward> Wards { get; }
    DbSet<Bed> Beds { get; }
    DbSet<AppUser> Users { get; }
    DbSet<UserWard> UserWards { get; }
    DbSet<PasswordResetRequest> PasswordResets { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<Patient> Patients { get; }
    DbSet<DietType> DietTypes { get; }
    DbSet<FoodItem> FoodItems { get; }
    DbSet<FoodEntryItem> FoodEntryItems { get; }
    DbSet<FoodItemDietType> FoodItemDietTypes { get; }
    DbSet<DietOrder> DietOrders { get; }
    DbSet<MealPlanItem> MealPlanItems { get; }
    DbSet<PlanVersion> PlanVersions { get; }
    DbSet<MealTracking> MealTrackings { get; }
    DbSet<MealFeedback> MealFeedbacks { get; }
    DbSet<DispatchReport> DispatchReports { get; }
    DbSet<Query> Queries { get; }
    DbSet<QueryMessage> QueryMessages { get; }
    DbSet<LabTest> LabTests { get; }
    DbSet<LabTestReportFile> LabTestReportFiles { get; }
    DbSet<LabTestView> LabTestViews { get; }
    DbSet<SensoryRequest> SensoryRequests { get; }
    DbSet<SensoryObservation> SensoryObservations { get; }
    DbSet<SensoryApproval> SensoryApprovals { get; }
    DatabaseFacade Database { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface ICurrentUser
{
    int Id { get; }
    int PatientId { get; }
    UserRole Role { get; }
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string hash);
}

public interface ITokenService
{
    (string Token, DateTime ExpiresAtUtc) Create(AppUser user);
    (string Token, DateTime ExpiresAtUtc) CreatePatient(Patient patient);
}

/// <summary>Delivers the one-time password for "forgot password". The default implementation writes it to the server log (no SMTP needed).</summary>
public interface IOtpSender
{
    Task SendAsync(AppUser user, string otp);
}

public interface IAuditLogger
{
    Task LogAsync(string action, string details, int? patientId = null, string? patientUhid = null, AppUser? actor = null, CancellationToken ct = default, Patient? patientActor = null);
}

/// <summary>Thrown for expected business errors; the API turns it into a ProblemDetails response.</summary>
public class AppException : Exception
{
    public int Status { get; }
    public AppException(string message, int status = 400) : base(message) { Status = status; }
}
