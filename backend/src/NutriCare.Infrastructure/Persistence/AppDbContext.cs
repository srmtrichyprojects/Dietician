using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Infrastructure.Persistence;

public class AppDbContext : DbContext, IAppDbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Department> Departments => Set<Department>();
    public DbSet<Ward> Wards => Set<Ward>();
    public DbSet<Bed> Beds => Set<Bed>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<UserWard> UserWards => Set<UserWard>();
    public DbSet<PasswordResetRequest> PasswordResets => Set<PasswordResetRequest>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<DietType> DietTypes => Set<DietType>();
    public DbSet<FoodItem> FoodItems => Set<FoodItem>();
    public DbSet<FoodEntryItem> FoodEntryItems => Set<FoodEntryItem>();
    public DbSet<FoodItemDietType> FoodItemDietTypes => Set<FoodItemDietType>();
    public DbSet<DietOrder> DietOrders => Set<DietOrder>();
    public DbSet<MealPlanItem> MealPlanItems => Set<MealPlanItem>();
    public DbSet<PlanVersion> PlanVersions => Set<PlanVersion>();
    public DbSet<MealTracking> MealTrackings => Set<MealTracking>();
    public DbSet<MealFeedback> MealFeedbacks => Set<MealFeedback>();
    public DbSet<DispatchReport> DispatchReports => Set<DispatchReport>();
    public DbSet<Query> Queries => Set<Query>();
    public DbSet<QueryMessage> QueryMessages => Set<QueryMessage>();
    public DbSet<LabTest> LabTests => Set<LabTest>();
    public DbSet<LabTestReportFile> LabTestReportFiles => Set<LabTestReportFile>();
    public DbSet<LabTestView> LabTestViews => Set<LabTestView>();
    public DbSet<SensoryRequest> SensoryRequests => Set<SensoryRequest>();
    public DbSet<SensoryObservation> SensoryObservations => Set<SensoryObservation>();
    public DbSet<SensoryApproval> SensoryApprovals => Set<SensoryApproval>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // every table is snake_case-free & plural: keep names readable in pgAdmin
        b.Entity<Department>(e => { e.ToTable("departments"); e.Property(x => x.Name).HasMaxLength(80).IsRequired(); e.HasIndex(x => x.Name).IsUnique(); });

        b.Entity<Ward>(e =>
        {
            e.ToTable("wards");
            e.Property(x => x.Name).HasMaxLength(40).IsRequired();
            e.Property(x => x.TotalBeds).IsRequired();
            e.HasIndex(x => x.Name).IsUnique();
            e.HasOne(x => x.Department).WithMany(d => d.Wards).HasForeignKey(x => x.DepartmentId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Bed>(e =>
        {
            e.ToTable("beds");
            e.Property(x => x.BedNo).HasMaxLength(20).IsRequired();
            e.HasIndex(x => new { x.WardId, x.BedNo }).IsUnique();
            e.HasOne(x => x.Ward).WithMany(w => w.Beds).HasForeignKey(x => x.WardId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<AppUser>(e =>
        {
            e.ToTable("users");
            e.Property(x => x.FullName).HasMaxLength(120).IsRequired();
            e.Property(x => x.Email).HasMaxLength(160).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.PasswordHash).HasMaxLength(100).IsRequired();
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Department).HasMaxLength(80);
            e.Property(x => x.Designation).HasMaxLength(120);
            e.Property(x => x.HospitalId).HasMaxLength(40).IsRequired();
            e.HasIndex(x => x.HospitalId).IsUnique();
            e.Property(x => x.RegistrationNo).HasMaxLength(40);
            e.Property(x => x.Phone).HasMaxLength(30);
            e.Ignore(x => x.Initials);
        });

        b.Entity<UserWard>(e =>
        {
            e.ToTable("user_wards");
            e.HasKey(x => new { x.UserId, x.WardId });
            e.HasOne(x => x.User).WithMany(u => u.Wards).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Ward).WithMany().HasForeignKey(x => x.WardId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<PasswordResetRequest>(e =>
        {
            e.ToTable("password_resets");
            e.Property(x => x.OtpHash).HasMaxLength(100).IsRequired();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<AuditLog>(e =>
        {
            e.ToTable("audit_logs");
            e.Property(x => x.UserName).HasMaxLength(120);
            e.Property(x => x.StaffId).HasMaxLength(40);
            e.Property(x => x.Role).HasMaxLength(20);
            e.Property(x => x.Action).HasMaxLength(60);
            e.Property(x => x.Details).HasMaxLength(2000);
            e.Property(x => x.PatientUhid).HasMaxLength(30);
            e.HasIndex(x => x.TimestampUtc);
            e.HasIndex(x => new { x.Role, x.TimestampUtc });
        });

        b.Entity<Notification>(e =>
        {
            e.ToTable("notifications");
            e.Property(x => x.Title).HasMaxLength(160);
            e.Property(x => x.Kind).HasMaxLength(20);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.Role, x.UserId, x.IsRead });
        });

        b.Entity<Patient>(e =>
        {
            e.ToTable("patients");
            e.Property(x => x.Uhid).HasMaxLength(30).IsRequired();
            e.HasIndex(x => x.Uhid).IsUnique();
            e.Property(x => x.IpNo).HasMaxLength(30).IsRequired();
            e.HasIndex(x => x.IpNo).IsUnique();
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.Sex).HasMaxLength(1);
            e.Property(x => x.Bed).HasMaxLength(20);
            e.Property(x => x.Condition).HasMaxLength(200);
            e.Property(x => x.PasswordHash).HasMaxLength(100).IsRequired();
            e.HasOne(x => x.Ward).WithMany().HasForeignKey(x => x.WardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.BedEntity).WithMany().HasForeignKey(x => x.BedId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<DietType>(e =>
        {
            e.ToTable("diet_types");
            e.Property(x => x.Name).HasMaxLength(80).IsRequired();
            e.Property(x => x.Division).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.Division, x.Name }).IsUnique();
        });

        b.Entity<FoodItem>(e =>
        {
            e.ToTable("food_items");
            e.Property(x => x.Code).HasMaxLength(10).IsRequired();
            e.HasIndex(x => x.Code).IsUnique();
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.CostCategory).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Price).HasPrecision(10, 2);
        });

        b.Entity<FoodEntryItem>(e =>
        {
            e.ToTable("food_entry_items");
            e.Property(x => x.ItemName).HasMaxLength(120).IsRequired();
            e.Property(x => x.Quantity).HasPrecision(10, 2);
            e.Property(x => x.Unit).HasMaxLength(12).IsRequired();
            e.HasOne(x => x.Food).WithMany(f => f.Items).HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<FoodItemDietType>(e =>
        {
            e.ToTable("food_item_diet_types");
            e.HasKey(x => new { x.FoodItemId, x.DietTypeName });
            e.Property(x => x.DietTypeName).HasMaxLength(80).IsRequired();
            e.HasOne(x => x.FoodItem).WithMany(f => f.DietTypes).HasForeignKey(x => x.FoodItemId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<DietOrder>(e =>
        {
            e.ToTable("diet_orders");
            e.Property(x => x.PatientType).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.PlanningMode).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Mode).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Division).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Confirmation).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.DietName).HasMaxLength(80);
            e.Property(x => x.SubType).HasMaxLength(120);
            e.Property(x => x.FoodAllergy).HasMaxLength(300);
            e.Property(x => x.DrugAllergy).HasMaxLength(300);
            e.Property(x => x.AssessmentJson).HasColumnType("jsonb");
            e.Property(x => x.CurrentVersion).HasDefaultValue(1);
            e.HasOne(x => x.Patient).WithMany(p => p.Orders).HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.OrderedByDoctor).WithMany().HasForeignKey(x => x.OrderedByDoctorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.AssignedDietitian).WithMany().HasForeignKey(x => x.AssignedDietitianId).OnDelete(DeleteBehavior.SetNull);
            // a patient can have only ONE active order
            e.HasIndex(x => x.PatientId).IsUnique().HasFilter("\"IsActive\" = TRUE").HasDatabaseName("ux_diet_orders_one_active_per_patient");
        });

        b.Entity<MealPlanItem>(e =>
        {
            e.ToTable("meal_plan_items");
            e.Property(x => x.DayNumber).HasDefaultValue(1);
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.FoodCode).HasMaxLength(16);
            e.Property(x => x.FoodName).HasMaxLength(160);
            e.Property(x => x.ItemsSummary).HasMaxLength(500);
            e.Property(x => x.CostCategory).HasMaxLength(20);
            e.Property(x => x.Price).HasPrecision(10, 2);
            e.Property(x => x.Unit).HasMaxLength(12);
            e.Property(x => x.Quantity).HasPrecision(10, 2);
            e.HasOne(x => x.DietOrder).WithMany(o => o.PlanItems).HasForeignKey(x => x.DietOrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.FoodItem).WithMany().HasForeignKey(x => x.FoodItemId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<PlanVersion>(e =>
        {
            e.ToTable("plan_versions");
            e.Property(x => x.SnapshotJson).HasColumnType("jsonb");
            e.HasIndex(x => new { x.DietOrderId, x.VersionNumber }).IsUnique();
            e.HasOne(x => x.DietOrder).WithMany(o => o.Versions).HasForeignKey(x => x.DietOrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.RevisedBy).WithMany().HasForeignKey(x => x.RevisedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<DispatchReport>(e =>
        {
            e.ToTable("dispatch_reports");
            e.HasOne(x => x.Ward).WithMany().HasForeignKey(x => x.WardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.DispatchedBy).WithMany().HasForeignKey(x => x.DispatchedById).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.AcknowledgedBy).WithMany().HasForeignKey(x => x.AcknowledgedByUserId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<MealTracking>(e =>
        {
            e.ToTable("meal_trackings");
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Stage).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Response).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Reason).HasMaxLength(1000);
            e.HasIndex(x => new { x.DietOrderId, x.Day, x.Slot }).IsUnique();
            e.HasIndex(x => x.Stage);
            e.HasOne(x => x.DietOrder).WithMany(o => o.Meals).HasForeignKey(x => x.DietOrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.DispatchReport).WithMany(d => d.Meals).HasForeignKey(x => x.DispatchReportId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<MealFeedback>(e =>
        {
            e.ToTable("meal_feedbacks");
            e.Property(x => x.MealSlot).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Rating).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Comment).HasMaxLength(500);
            e.HasIndex(x => new { x.PatientId, x.OrderId, x.DayNumber, x.MealSlot }).IsUnique();
            e.HasOne(x => x.Patient).WithMany().HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.SubmittedByNurse).WithMany().HasForeignKey(x => x.SubmittedByNurseId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Query>(e =>
        {
            e.ToTable("queries");
            e.Property(x => x.FromRole).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ToRole).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Text).HasMaxLength(2000);
            e.Property(x => x.Subject).HasMaxLength(100);
            e.HasOne(x => x.Patient).WithMany().HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Ward).WithMany().HasForeignKey(x => x.WardId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.CreatedBy).WithMany().HasForeignKey(x => x.CreatedById).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ResolvedBy).WithMany().HasForeignKey(x => x.ResolvedById).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => new { x.ToRole, x.Status });
            e.HasIndex(x => new { x.PatientId, x.FromRole, x.ToRole });
        });

        b.Entity<QueryMessage>(e =>
        {
            e.ToTable("query_messages");
            e.Property(x => x.SenderRole).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Text).HasMaxLength(2000);
            e.HasOne(x => x.Query).WithMany(q => q.Messages).HasForeignKey(x => x.QueryId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Sender).WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<LabTest>(e =>
        {
            e.ToTable("lab_tests");
            e.Property(x => x.TestName).HasMaxLength(200).IsRequired();
            e.Property(x => x.Instruction).HasMaxLength(1000);
            e.Property(x => x.Priority).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Patient).WithMany().HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.RequestedByDoctor).WithMany().HasForeignKey(x => x.RequestedByDoctorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ReportedByUser).WithMany().HasForeignKey(x => x.ReportedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => new { x.PatientId, x.Priority, x.SortOrder });
            e.HasIndex(x => new { x.PatientId, x.OrderNo }).IsUnique();
            e.Property(x => x.OrderCode).HasMaxLength(40).IsRequired();
            e.HasIndex(x => x.OrderCode).IsUnique();
        });

        b.Entity<SensoryRequest>(e =>
        {
            e.ToTable("sensory_requests");
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.RequestedBy).WithMany().HasForeignKey(x => x.RequestedByUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.Date, x.Slot }).IsUnique();
        });

        b.Entity<SensoryObservation>(e =>
        {
            e.ToTable("sensory_observations");
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.FoodCode).HasMaxLength(16).IsRequired();
            e.Property(x => x.FoodName).HasMaxLength(160).IsRequired();
            e.Property(x => x.Observation).HasMaxLength(1000);
            e.HasOne(x => x.ObservedBy).WithMany().HasForeignKey(x => x.ObservedByUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.Date, x.Slot, x.FoodCode, x.FoodName }).IsUnique();
        });

        b.Entity<SensoryApproval>(e =>
        {
            e.ToTable("sensory_approvals");
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.ApprovedBy).WithMany().HasForeignKey(x => x.ApprovedByUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.Date, x.Slot }).IsUnique();
        });

        b.Entity<LabTestView>(e =>
        {
            e.ToTable("lab_test_views");
            e.HasOne(x => x.LabTest).WithMany().HasForeignKey(x => x.LabTestId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.LabTestId, x.UserId }).IsUnique();
        });

        b.Entity<LabTestReportFile>(e =>
        {
            e.ToTable("lab_test_report_files");
            e.Property(x => x.FileName).HasMaxLength(255).IsRequired();
            e.Property(x => x.ContentType).HasMaxLength(120).IsRequired();
            e.Property(x => x.StoragePath).HasMaxLength(500);
            e.HasOne(x => x.LabTest).WithMany(t => t.ReportFiles).HasForeignKey(x => x.LabTestId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.UploadedByUser).WithMany().HasForeignKey(x => x.UploadedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => x.LabTestId);
        });
    }
}
