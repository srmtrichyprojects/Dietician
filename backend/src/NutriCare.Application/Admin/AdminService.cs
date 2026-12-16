using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Auth;
using NutriCare.Application.Common;
using NutriCare.Application.LabTests;
using NutriCare.Application.Lookups;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Admin;

public record RoleCountDto(string Role, int Count);

public record AuditLogDto(
    int Id, DateTime TimestampUtc, int? UserId, string UserName, string StaffId,
    string Role, string Action, string Details, int? PatientId, string? PatientUhid, string? PatientName);

public record AdminDashboardDto(int TotalUsers, int DepartmentsCount, List<RoleCountDto> UsersByRole, List<AuditLogDto> RecentLogs);

public record AdminUserDto(
    int Id, string StaffId, string FullName, string Email, string Role, string Department,
    string Designation, string Phone, bool OnDuty, bool IsActive, List<WardDto> Wards);

public record SaveAdminUserRequest(
    string StaffId, string FullName, string Email, UserRole Role, string Department,
    string Designation, string Phone, string? Password, List<int> WardIds);

public record DepartmentDto(int Id, string Name);
public record SaveDepartmentRequest(string Name);

public record AdminWardDto(int Id, string Name, int DepartmentId, string Department, int TotalBeds, int OccupiedBeds, int VacantBeds);
public record SaveWardRequest(string Name, int DepartmentId, int TotalBeds);

public record AdminBedDto(int Id, int WardId, string BedNo, string Status, int? PatientId, string? PatientName, string? PatientUhid);
public record SaveBedRequest(string BedNo);

public record PagedResult<T>(List<T> Items, int Total, int Page, int PageSize);

public record AdminReportRowDto(
    int PatientId, string Uhid, string IpNo, string Name, string Department, string Ward, string Bed,
    string DoctorName, string DietType, string Status, DateOnly AdmittedOn);

public record AdminReportTimelineItemDto(string Step, string Status, string Detail);
public record AdminReportMealItemDto(int DayNumber, string Slot, string? FoodCode, string FoodName, decimal Quantity, string Unit, int Calories, string Instruction);
public record AdminReportMealLogDto(int Day, string Slot, string Food, string Stage, string? Response, string? Reason, string? ReceivedBy);
public record AdminReportQueriesSummaryDto(int Total, int Pending, int Resolved);

public record AdminPatientReportDto(
    int PatientId, string Name, string Uhid, string IpNo, int Age, string Sex,
    string Department, string Ward, string Bed, DateOnly AdmittedOn, string Condition,
    string? DoctorName, string? DietitianName, string? Mode, string? Summary, int? Days, DateOnly? StartDate,
    string ClinicalNotes, string Remarks, List<AdminReportMealItemDto> PlanItems,
    List<AdminReportTimelineItemDto> Timeline,
    int TotalMeals, int DeliveredMeals, int ReceivedMeals, int FullyConsumed, int PartiallyConsumed, int NotConsumed,
    List<AdminReportMealLogDto> Meals,
    List<LabTestDto> LabTests,
    AdminReportQueriesSummaryDto Queries);

public record AdminFoodDto(
    int Id, string Code, string Name, int CaloriesPerUnit, string CostCategory, decimal Price,
    string ItemsSummary, List<FoodSubItemDto> Items, List<string> DietTypes,
    bool IsActive, DateTime CreatedAtUtc, DateTime UpdatedAtUtc);

public record SaveAdminFoodRequest(
    string Name, int CaloriesPerUnit, string CostCategory, decimal? Price,
    List<string> DietTypes, List<FoodSubItemDto> Items, bool IsActive, bool? IsCombo = null);

public record CreateFoodsBatchRequest(List<SaveAdminFoodRequest> Foods);

public record AdminFoodMetaDto(List<string> DietTypes);

public interface IAdminService
{
    Task<AdminDashboardDto> GetDashboardAsync(CancellationToken ct);
    Task<List<AdminUserDto>> ListUsersAsync(UserRole? role, string? search, CancellationToken ct);
    Task<AdminUserDto> CreateUserAsync(SaveAdminUserRequest req, CancellationToken ct);
    Task<AdminUserDto> UpdateUserAsync(int id, SaveAdminUserRequest req, CancellationToken ct);
    Task<List<DepartmentDto>> ListDepartmentsAsync(CancellationToken ct);
    Task<DepartmentDto> CreateDepartmentAsync(SaveDepartmentRequest req, CancellationToken ct);
    Task<List<AdminWardDto>> ListWardsAsync(CancellationToken ct);
    Task<AdminWardDto> CreateWardAsync(SaveWardRequest req, CancellationToken ct);
    Task<AdminWardDto> UpdateWardAsync(int id, SaveWardRequest req, CancellationToken ct);
    Task<List<AdminBedDto>> ListBedsAsync(int wardId, CancellationToken ct);
    Task<AdminBedDto> CreateBedAsync(int wardId, SaveBedRequest req, CancellationToken ct);
    Task<AdminBedDto> UpdateBedAsync(int bedId, SaveBedRequest req, CancellationToken ct);
    Task<PagedResult<AuditLogDto>> ListWorkLogsAsync(string? search, DateOnly? from, DateOnly? to, int page, int pageSize, CancellationToken ct);
    Task<PagedResult<AdminReportRowDto>> ListReportsAsync(string? search, DateOnly? from, DateOnly? to, int page, int pageSize, CancellationToken ct);
    Task<AdminPatientReportDto> GetReportDetailAsync(int patientId, CancellationToken ct);
    Task<AdminFoodMetaDto> GetFoodMetaAsync(CancellationToken ct);
    Task<PagedResult<AdminFoodDto>> ListFoodsAsync(string? search, string? dietType, string? costCategory, bool? active, int page, int pageSize, CancellationToken ct);
    Task<AdminFoodDto> CreateFoodAsync(SaveAdminFoodRequest req, CancellationToken ct);
    Task<List<AdminFoodDto>> CreateFoodsBatchAsync(CreateFoodsBatchRequest req, CancellationToken ct);
    Task<AdminFoodDto> UpdateFoodAsync(int id, SaveAdminFoodRequest req, CancellationToken ct);
}

public class AdminService : IAdminService
{
    private static readonly UserRole[] StaffRoles =
    {
        UserRole.Doctor, UserRole.Dietitian, UserRole.Nurse, UserRole.Kitchen, UserRole.Transport
    };

    private readonly IAppDbContext _db;
    private readonly IPasswordHasher _hasher;
    private readonly IAuditLogger _audit;

    public AdminService(IAppDbContext db, IPasswordHasher hasher, IAuditLogger audit)
    {
        _db = db; _hasher = hasher; _audit = audit;
    }

    private async Task<List<AuditLogDto>> MapLogsAsync(List<AuditLog> logs, CancellationToken ct)
    {
        var pids = logs.Where(l => l.PatientId.HasValue).Select(l => l.PatientId!.Value).Distinct().ToList();
        var names = pids.Count == 0
            ? new Dictionary<int, string>()
            : await _db.Patients.AsNoTracking().Where(p => pids.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.Name, ct);

        return logs.Select(l => new AuditLogDto(
            l.Id, l.TimestampUtc, l.UserId, l.UserName, l.StaffId, l.Role, l.Action, l.Details,
            l.PatientId, l.PatientUhid, l.PatientId.HasValue && names.TryGetValue(l.PatientId.Value, out var pn) ? pn : null)).ToList();
    }

    public async Task<AdminDashboardDto> GetDashboardAsync(CancellationToken ct)
    {
        var counts = await _db.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Role != UserRole.Admin)
            .GroupBy(u => u.Role)
            .Select(g => new { Role = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var byRole = StaffRoles.Select(r => new RoleCountDto(r.ToString(), counts.FirstOrDefault(c => c.Role == r)?.Count ?? 0)).ToList();
        var totalUsers = byRole.Sum(x => x.Count);
        var deptCount = await _db.Departments.CountAsync(ct);
        var recentRaw = await _db.AuditLogs.AsNoTracking()
            .OrderByDescending(x => x.TimestampUtc).ThenByDescending(x => x.Id)
            .Take(10).ToListAsync(ct);
        var recent = await MapLogsAsync(recentRaw, ct);
        return new AdminDashboardDto(totalUsers, deptCount, byRole, recent);
    }

    private static AdminUserDto ToUserDto(AppUser u) => new(
        u.Id, u.HospitalId, u.FullName, u.Email, u.Role.ToString(), u.Department, u.Designation, u.Phone, u.OnDuty, u.IsActive,
        u.Wards.OrderBy(w => w.Ward.Name).Select(w => new WardDto(w.WardId, w.Ward.Name, w.Ward.Department.Name)).ToList());

    public async Task<List<AdminUserDto>> ListUsersAsync(UserRole? role, string? search, CancellationToken ct)
    {
        var q = _db.Users.AsNoTracking()
            .Include(u => u.Wards).ThenInclude(w => w.Ward).ThenInclude(w => w.Department)
            .Where(u => u.Role != UserRole.Admin);
        if (role.HasValue) q = q.Where(u => u.Role == role.Value);
        var s = search?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(s))
            q = q.Where(u => u.FullName.ToLower().Contains(s) || u.HospitalId.ToLower().Contains(s) || u.Email.ToLower().Contains(s));

        var list = await q.OrderBy(u => u.FullName).ToListAsync(ct);
        return list.Select(ToUserDto).ToList();
    }

    private async Task<List<int>> ValidateUserRequestAsync(SaveAdminUserRequest req, int? editingId, CancellationToken ct)
    {
        if (!StaffRoles.Contains(req.Role))
            throw new AppException("Select a valid staff role (Doctor, Dietitian, Nurse, Kitchen, or Transport).");
        if (string.IsNullOrWhiteSpace(req.FullName)) throw new AppException("Full name is required.");
        if (string.IsNullOrWhiteSpace(req.Email)) throw new AppException("Email is required.");
        if (string.IsNullOrWhiteSpace(req.Department)) throw new AppException("Department is required.");
        if (string.IsNullOrWhiteSpace(req.Designation)) throw new AppException("Designation is required.");

        var email = req.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email == email && u.Id != editingId, ct))
            throw new AppException("An account with this email already exists.");

        if (!editingId.HasValue)
        {
            var staffId = (req.StaffId ?? "").Trim();
            if (staffId.Length == 0) throw new AppException("Staff ID is required.");
            if (await _db.Users.AnyAsync(u => u.HospitalId.ToLower() == staffId.ToLower(), ct))
                throw new AppException($"Staff ID '{staffId}' is already in use.");
            if (string.IsNullOrEmpty(req.Password) || req.Password.Length < 8)
                throw new AppException("Initial password must be at least 8 characters.");
        }
        else if (!string.IsNullOrEmpty(req.Password) && req.Password.Length < 8)
        {
            throw new AppException("New password must be at least 8 characters.");
        }

        var wardIds = (req.WardIds ?? new()).Distinct().ToList();
        if (req.Role == UserRole.Nurse)
        {
            if (wardIds.Count != 1) throw new AppException("A nurse must be assigned to exactly one ward.");
        }
        else if (req.Role == UserRole.Doctor)
        {
            if (wardIds.Count == 0) throw new AppException("A doctor must be assigned to at least one ward.");
        }
        else
        {
            wardIds.Clear();
        }

        if (wardIds.Count > 0)
        {
            var found = await _db.Wards.CountAsync(w => wardIds.Contains(w.Id), ct);
            if (found != wardIds.Count) throw new AppException("One or more selected wards do not exist.");
        }

        return wardIds;
    }

    public async Task<AdminUserDto> CreateUserAsync(SaveAdminUserRequest req, CancellationToken ct)
    {
        var wardIds = await ValidateUserRequestAsync(req, null, ct);
        var user = new AppUser
        {
            HospitalId = req.StaffId.Trim(),
            FullName = req.FullName.Trim(),
            Email = req.Email.Trim().ToLowerInvariant(),
            PasswordHash = _hasher.Hash(req.Password!),
            Role = req.Role,
            Department = req.Department.Trim(),
            Designation = req.Designation.Trim(),
            Phone = (req.Phone ?? "").Trim()
        };
        foreach (var wid in wardIds) user.Wards.Add(new UserWard { WardId = wid });
        _db.Users.Add(user);
        await _audit.LogAsync("AdminUserCreated", $"Created {user.Role} {user.FullName} ({user.HospitalId})", ct: ct);
        await _db.SaveChangesAsync(ct);

        var loaded = await _db.Users.AsNoTracking()
            .Include(u => u.Wards).ThenInclude(w => w.Ward).ThenInclude(w => w.Department)
            .FirstAsync(u => u.Id == user.Id, ct);
        return ToUserDto(loaded);
    }

    public async Task<AdminUserDto> UpdateUserAsync(int id, SaveAdminUserRequest req, CancellationToken ct)
    {
        var user = await _db.Users
            .Include(u => u.Wards).ThenInclude(w => w.Ward).ThenInclude(w => w.Department)
            .FirstOrDefaultAsync(u => u.Id == id && u.Role != UserRole.Admin, ct)
            ?? throw new AppException("Staff user not found.", 404);

        var wardIds = await ValidateUserRequestAsync(req, id, ct);

        user.FullName = req.FullName.Trim();
        user.Email = req.Email.Trim().ToLowerInvariant();
        user.Role = req.Role;
        user.Department = req.Department.Trim();
        user.Designation = req.Designation.Trim();
        user.Phone = (req.Phone ?? "").Trim();
        if (!string.IsNullOrEmpty(req.Password)) user.PasswordHash = _hasher.Hash(req.Password);

        user.Wards.Clear();
        foreach (var wid in wardIds) user.Wards.Add(new UserWard { UserId = user.Id, WardId = wid });

        await _audit.LogAsync("AdminUserUpdated", $"Updated {user.Role} {user.FullName} ({user.HospitalId})", ct: ct);
        await _db.SaveChangesAsync(ct);

        var reloaded = await _db.Users.AsNoTracking()
            .Include(u => u.Wards).ThenInclude(w => w.Ward).ThenInclude(w => w.Department)
            .FirstAsync(u => u.Id == user.Id, ct);
        return ToUserDto(reloaded);
    }

    public async Task<List<DepartmentDto>> ListDepartmentsAsync(CancellationToken ct) =>
        await _db.Departments.AsNoTracking().OrderBy(d => d.Name).Select(d => new DepartmentDto(d.Id, d.Name)).ToListAsync(ct);

    public async Task<DepartmentDto> CreateDepartmentAsync(SaveDepartmentRequest req, CancellationToken ct)
    {
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) throw new AppException("Department name is required.");
        if (await _db.Departments.AnyAsync(d => d.Name.ToLower() == name.ToLower(), ct))
            throw new AppException($"Department '{name}' already exists.");

        var dept = new Department { Name = name };
        _db.Departments.Add(dept);
        await _audit.LogAsync("Department added", name, ct: ct);
        await _db.SaveChangesAsync(ct);
        return new DepartmentDto(dept.Id, dept.Name);
    }

    public async Task<List<AdminWardDto>> ListWardsAsync(CancellationToken ct)
    {
        var wards = await _db.Wards.AsNoTracking().Include(w => w.Department).Include(w => w.Beds).OrderBy(w => w.Name).ToListAsync(ct);
        var admitted = await _db.Patients.AsNoTracking().Where(p => p.IsAdmitted).ToListAsync(ct);

        return wards.Select(w =>
        {
            var wardPatients = admitted.Where(p => p.WardId == w.Id).ToList();
            var occ = wardPatients.Count;
            var total = w.TotalBeds;
            return new AdminWardDto(w.Id, w.Name, w.DepartmentId, w.Department.Name, total, occ, Math.Max(0, total - occ));
        }).ToList();
    }

    public async Task<AdminWardDto> CreateWardAsync(SaveWardRequest req, CancellationToken ct)
    {
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) throw new AppException("Ward name is required.");
        if (!await _db.Departments.AnyAsync(d => d.Id == req.DepartmentId, ct)) throw new AppException("Select a valid department.");
        if (req.TotalBeds < 1) throw new AppException("Total beds must be at least 1.");
        if (await _db.Wards.AnyAsync(w => w.Name.ToLower() == name.ToLower(), ct))
            throw new AppException($"Ward '{name}' already exists.");

        var ward = new Ward { Name = name, DepartmentId = req.DepartmentId, TotalBeds = req.TotalBeds };
        _db.Wards.Add(ward);
        await _audit.LogAsync("AdminWardCreated", $"Created ward {name} ({req.TotalBeds} beds)", ct: ct);
        await _db.SaveChangesAsync(ct);
        return (await ListWardsAsync(ct)).First(w => w.Id == ward.Id);
    }

    public async Task<AdminWardDto> UpdateWardAsync(int id, SaveWardRequest req, CancellationToken ct)
    {
        var ward = await _db.Wards.FirstOrDefaultAsync(w => w.Id == id, ct) ?? throw new AppException("Ward not found.", 404);
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) throw new AppException("Ward name is required.");
        if (!await _db.Departments.AnyAsync(d => d.Id == req.DepartmentId, ct)) throw new AppException("Select a valid department.");
        if (req.TotalBeds < 1) throw new AppException("Total beds must be at least 1.");
        if (await _db.Wards.AnyAsync(w => w.Name.ToLower() == name.ToLower() && w.Id != id, ct))
            throw new AppException($"Ward '{name}' already exists.");

        var admittedCount = await _db.Patients.CountAsync(p => p.IsAdmitted && p.WardId == id, ct);
        if (req.TotalBeds < admittedCount)
            throw new AppException($"Total beds cannot be less than currently admitted patients ({admittedCount}).");

        ward.Name = name;
        ward.DepartmentId = req.DepartmentId;
        ward.TotalBeds = req.TotalBeds;
        await _audit.LogAsync("AdminWardUpdated", $"Updated ward {name} ({req.TotalBeds} beds)", ct: ct);
        await _db.SaveChangesAsync(ct);
        return (await ListWardsAsync(ct)).First(w => w.Id == ward.Id);
    }

    public async Task<List<AdminBedDto>> ListBedsAsync(int wardId, CancellationToken ct)
    {
        if (!await _db.Wards.AnyAsync(w => w.Id == wardId, ct)) throw new AppException("Ward not found.", 404);
        var beds = await _db.Beds.AsNoTracking().Where(b => b.WardId == wardId).ToListAsync(ct);
        var admitted = await _db.Patients.AsNoTracking().Where(p => p.IsAdmitted && p.WardId == wardId).ToListAsync(ct);

        return beds
            .OrderBy(b => int.TryParse(Labels.Bed(b.BedNo), out var n) ? n : int.MaxValue)
            .ThenBy(b => b.BedNo)
            .Select(b =>
            {
                var p = admitted.FirstOrDefault(x => x.BedId == b.Id || (x.BedId == null && Labels.Bed(x.Bed) == Labels.Bed(b.BedNo)));
                return new AdminBedDto(b.Id, b.WardId, Labels.Bed(b.BedNo), p != null ? "Occupied" : "Vacant", p?.Id, p?.Name, p?.Uhid);
            }).ToList();
    }

    public async Task<AdminBedDto> CreateBedAsync(int wardId, SaveBedRequest req, CancellationToken ct)
    {
        var ward = await _db.Wards.FirstOrDefaultAsync(w => w.Id == wardId, ct) ?? throw new AppException("Ward not found.", 404);
        var bedNo = Labels.Bed(req.BedNo);
        if (string.IsNullOrWhiteSpace(bedNo)) throw new AppException("Bed No. is required.");

        var existing = await _db.Beds.AsNoTracking().Where(b => b.WardId == wardId).Select(b => b.BedNo).ToListAsync(ct);
        if (existing.Any(x => string.Equals(Labels.Bed(x), bedNo, StringComparison.OrdinalIgnoreCase)))
            throw new AppException($"Bed '{bedNo}' already exists in {ward.Name}.");

        var bed = new Bed { WardId = wardId, BedNo = bedNo };
        _db.Beds.Add(bed);
        await _audit.LogAsync("AdminBedCreated", $"Added bed {bedNo} in {ward.Name}", ct: ct);
        await _db.SaveChangesAsync(ct);
        return (await ListBedsAsync(wardId, ct)).First(b => b.Id == bed.Id);
    }

    public async Task<AdminBedDto> UpdateBedAsync(int bedId, SaveBedRequest req, CancellationToken ct)
    {
        var bed = await _db.Beds.Include(b => b.Ward).FirstOrDefaultAsync(b => b.Id == bedId, ct)
                  ?? throw new AppException("Bed not found.", 404);
        var bedNo = Labels.Bed(req.BedNo);
        if (string.IsNullOrWhiteSpace(bedNo)) throw new AppException("Bed No. is required.");

        var others = await _db.Beds.AsNoTracking().Where(b => b.WardId == bed.WardId && b.Id != bedId).ToListAsync(ct);
        if (others.Any(x => string.Equals(Labels.Bed(x.BedNo), bedNo, StringComparison.OrdinalIgnoreCase)))
            throw new AppException($"Bed '{bedNo}' already exists in {bed.Ward.Name}.");

        var oldNo = bed.BedNo;
        bed.BedNo = bedNo;
        var linkedPatients = await _db.Patients.Where(p => p.BedId == bed.Id || (p.BedId == null && p.WardId == bed.WardId && p.Bed == oldNo)).ToListAsync(ct);
        foreach (var p in linkedPatients) { p.BedId = bed.Id; p.Bed = bedNo; }

        await _audit.LogAsync("AdminBedUpdated", $"Updated bed {oldNo} -> {bedNo} in {bed.Ward.Name}", ct: ct);
        await _db.SaveChangesAsync(ct);
        return (await ListBedsAsync(bed.WardId, ct)).First(b => b.Id == bed.Id);
    }

    public async Task<PagedResult<AuditLogDto>> ListWorkLogsAsync(string? search, DateOnly? from, DateOnly? to, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize <= 0 ? 20 : pageSize, 1, 100);

        var q = _db.AuditLogs.AsNoTracking().AsQueryable();
        var s = search?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(s))
            q = q.Where(x => x.UserName.ToLower().Contains(s)
                          || x.StaffId.ToLower().Contains(s)
                          || x.Action.ToLower().Contains(s)
                          || x.Details.ToLower().Contains(s)
                          || (x.PatientUhid != null && x.PatientUhid.ToLower().Contains(s)));

        if (from.HasValue)
        {
            var startUtc = DateTime.SpecifyKind(from.Value.ToDateTime(TimeOnly.MinValue).AddHours(-5.5), DateTimeKind.Utc);
            q = q.Where(x => x.TimestampUtc >= startUtc);
        }
        if (to.HasValue)
        {
            var endUtc = DateTime.SpecifyKind(to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue).AddHours(-5.5), DateTimeKind.Utc);
            q = q.Where(x => x.TimestampUtc < endUtc);
        }

        var total = await q.CountAsync(ct);
        var raw = await q.OrderByDescending(x => x.TimestampUtc).ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var items = await MapLogsAsync(raw, ct);
        return new PagedResult<AuditLogDto>(items, total, page, pageSize);
    }

    public async Task<PagedResult<AdminReportRowDto>> ListReportsAsync(string? search, DateOnly? from, DateOnly? to, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize <= 0 ? 20 : pageSize, 1, 100);

        var q = _db.Patients.AsNoTracking().Include(p => p.Ward).ThenInclude(w => w.Department).AsQueryable();
        var s = search?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(s))
            q = q.Where(p => p.Name.ToLower().Contains(s) || p.Uhid.ToLower().Contains(s) || p.IpNo.ToLower().Contains(s));
        if (from.HasValue) q = q.Where(p => p.AdmittedOn >= from.Value);
        if (to.HasValue) q = q.Where(p => p.AdmittedOn <= to.Value);

        var total = await q.CountAsync(ct);
        var patients = await q.OrderByDescending(p => p.AdmittedOn).ThenByDescending(p => p.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);

        var ids = patients.Select(p => p.Id).ToList();
        var orders = await _db.DietOrders.AsNoTracking()
            .Include(o => o.OrderedByDoctor)
            .Include(o => o.PlanItems)
            .Include(o => o.Meals)
            .Where(o => ids.Contains(o.PatientId))
            .OrderByDescending(o => o.IsActive).ThenByDescending(o => o.Id)
            .ToListAsync(ct);

        var pendingQueryPatientIds = (await _db.Queries.AsNoTracking()
            .Where(qu => qu.Status == QueryStatus.Pending && qu.PatientId != null && ids.Contains(qu.PatientId.Value))
            .Select(qu => qu.PatientId!.Value)
            .Distinct()
            .ToListAsync(ct)).ToHashSet();
        var today = OrderRules.Today();

        var rows = patients.Select(p =>
        {
            var o = orders.FirstOrDefault(x => x.PatientId == p.Id);
            return new AdminReportRowDto(
                p.Id, p.Uhid, p.IpNo, p.Name, p.Ward.Department.Name, p.Ward.Name, Labels.Bed(p.Bed),
                o?.OrderedByDoctor?.FullName ?? "—",
                o != null ? Labels.Mode(o.Mode) : "—",
                o == null ? "No review" : OrderRules.DietitianStatus(o, today, pendingQueryPatientIds.Contains(p.Id)),
                p.AdmittedOn);
        }).ToList();

        return new PagedResult<AdminReportRowDto>(rows, total, page, pageSize);
    }

    public async Task<AdminPatientReportDto> GetReportDetailAsync(int patientId, CancellationToken ct)
    {
        var p = await _db.Patients.AsNoTracking()
            .Include(x => x.Ward).ThenInclude(w => w.Department)
            .FirstOrDefaultAsync(x => x.Id == patientId, ct)
            ?? throw new AppException("Patient not found.", 404);

        var o = await _db.DietOrders.AsNoTracking()
            .Include(x => x.OrderedByDoctor)
            .Include(x => x.AssignedDietitian)
            .Include(x => x.PlanItems).ThenInclude(i => i.FoodItem)
            .Include(x => x.Meals).ThenInclude(m => m.ReceivedBy)
            .Where(x => x.PatientId == patientId)
            .OrderByDescending(x => x.IsActive).ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

        var planItems = o == null ? new List<AdminReportMealItemDto>()
            : o.PlanItems.OrderBy(i => i.DayNumber).ThenBy(i => i.Slot).ThenBy(i => i.Id)
                .Select(i => new AdminReportMealItemDto(
                    i.DayNumber, Labels.Slot(i.Slot),
                    !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : i.FoodItem?.Code,
                    i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction))
                .ToList();

        var timeline = new List<AdminReportTimelineItemDto>();
        if (o != null)
        {
            timeline.Add(new("Doctor Review", "Done", $"{o.OrderedByDoctor?.FullName ?? "Doctor"} · {Labels.Summary(o)}"));
            timeline.Add(new("Diet Chart", o.ChartPrescribed ? "Done" : "Pending", o.ChartPrescribed ? $"{o.AssignedDietitian?.FullName ?? "Dietitian"} prescribed chart" : "Awaiting dietitian"));
            if (o.Mode == FeedingMode.Oral)
            {
                var confText = o.Confirmation == ConfirmationStatus.Confirmed ? "Confirmed with patient"
                    : o.Confirmation == ConfirmationStatus.Declined ? "Declined by patient"
                    : o.ChartPrescribed ? "Pending nurse confirmation" : "Waiting for chart";
                timeline.Add(new("Nurse Confirmation", o.Confirmation == ConfirmationStatus.Confirmed ? "Done" : o.Confirmation == ConfirmationStatus.Declined ? "Declined" : "Pending", confText));
            }
            if (o.Mode == FeedingMode.Npo)
                timeline.Add(new("NPO Acknowledgement", o.NpoAcknowledged ? "Done" : "Pending", o.NpoAcknowledged ? "Acknowledged by nurse" : "Awaiting nurse"));
            else
                timeline.Add(new("Kitchen Freeze", o.Frozen ? "Done" : "Pending", o.Frozen ? "Frozen & sent to kitchen" : "Not frozen yet"));

            if (o.Mode != FeedingMode.Npo)
            {
                var delivered = o.Meals.Count(m => m.Stage >= MealStage.Delivered);
                timeline.Add(new("Delivery", delivered > 0 ? "Done" : "Pending", o.Frozen ? $"{delivered}/{o.Meals.Count} meals delivered" : "Waiting for freeze"));
            }
        }

        var meals = o == null ? new List<AdminReportMealLogDto>()
            : o.Meals.OrderBy(m => m.Day).ThenBy(m => m.Slot)
                .Select(m => new AdminReportMealLogDto(m.Day, Labels.Slot(m.Slot), OrderRules.FoodFor(o, m.Day, m.Slot),
                    m.Stage.ToString(), m.Response == ConsumptionResponse.None ? null : Labels.Response(m.Response), m.Reason, m.ReceivedBy?.FullName))
                .ToList();

        var labRows = await _db.LabTests.AsNoTracking()
            .Include(t => t.RequestedByDoctor)
            .Include(t => t.ReportFiles)
            .Where(t => t.PatientId == patientId)
            .OrderByDescending(t => t.Priority).ThenBy(t => t.SortOrder).ThenBy(t => t.Id)
            .ToListAsync(ct);

        var labs = labRows.Select(t => new LabTestDto(
            t.Id, t.PatientId, p.Name, p.Uhid, p.IpNo, t.TestName, t.Instruction, t.Priority, t.OrderNo, t.IsMandatory, t.SortOrder, t.Status,
            t.RequestedByDoctor?.FullName ?? "", t.RequestedAtUtc, t.ReportedAtUtc,
            t.ReportFiles.OrderBy(f => f.Id).Select(f => new LabTestReportFileDto(f.Id, f.FileName, f.ContentType, f.SizeBytes, f.UploadedAtUtc)).ToList(), t.OrderCode)).ToList();

        var queries = await _db.Queries.AsNoTracking().Where(q => q.PatientId == patientId).Select(q => q.Status).ToListAsync(ct);
        var qSummary = new AdminReportQueriesSummaryDto(queries.Count, queries.Count(s => s == QueryStatus.Pending), queries.Count(s => s == QueryStatus.Resolved));

        return new AdminPatientReportDto(
            p.Id, p.Name, p.Uhid, p.IpNo, p.Age, p.Sex, p.Ward.Department.Name, p.Ward.Name, Labels.Bed(p.Bed), p.AdmittedOn, p.Condition,
            o?.OrderedByDoctor?.FullName, o?.AssignedDietitian?.FullName, o != null ? Labels.Mode(o.Mode) : null, o != null ? Labels.Summary(o) : null,
            o?.Days, o?.StartDate, o?.ClinicalNotes ?? "", o?.Remarks ?? "", planItems, timeline,
            meals.Count,
            o?.Meals.Count(m => m.Stage >= MealStage.Delivered) ?? 0,
            o?.Meals.Count(m => m.Stage == MealStage.Received) ?? 0,
            o?.Meals.Count(m => m.Response == ConsumptionResponse.Fully) ?? 0,
            o?.Meals.Count(m => m.Response == ConsumptionResponse.Partially) ?? 0,
            o?.Meals.Count(m => m.Response == ConsumptionResponse.NotConsumed) ?? 0,
            meals, labs, qSummary);
    }

    private static readonly string[] AllowedUnits = { "pcs", "g", "ml" };

    private static AdminFoodDto ToFoodDto(FoodItem f) => new(
        f.Id, f.Code, f.Name, f.CaloriesPerUnit, f.CostCategory.ToString(),
        f.CostCategory == CostCategory.Free ? 0m : f.Price,
        Labels.FoodItemsSummary(f.Items),
        f.Items.OrderBy(i => i.SortOrder).ThenBy(i => i.Id)
            .Select(i => new FoodSubItemDto(i.ItemName, i.Quantity, i.Unit, i.SortOrder)).ToList(),
        f.DietTypes.Select(d => d.DietTypeName).OrderBy(x => x).ToList(),
        f.IsActive, f.CreatedAt, f.UpdatedAtUtc);

    public async Task<AdminFoodMetaDto> GetFoodMetaAsync(CancellationToken ct)
    {
        var dietTypes = await _db.DietTypes.AsNoTracking()
            .Select(d => d.Name)
            .Distinct()
            .OrderBy(x => x)
            .ToListAsync(ct);

        return new AdminFoodMetaDto(dietTypes);
    }

    public async Task<PagedResult<AdminFoodDto>> ListFoodsAsync(string? search, string? dietType, string? costCategory, bool? active, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize <= 0 ? 20 : pageSize, 1, 100);

        var q = _db.FoodItems.AsNoTracking()
            .Include(f => f.Items)
            .Include(f => f.DietTypes)
            .AsQueryable();

        var s = search?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(s))
            q = q.Where(f => f.Code.ToLower().Contains(s)
                          || f.Name.ToLower().Contains(s)
                          || f.Items.Any(i => i.ItemName.ToLower().Contains(s)));

        if (!string.IsNullOrWhiteSpace(dietType))
        {
            var dt = dietType.Trim();
            q = q.Where(f => f.DietTypes.Any(d => d.DietTypeName == dt));
        }

        if (!string.IsNullOrWhiteSpace(costCategory))
        {
            var catRaw = costCategory.Trim();
            if (string.Equals(catRaw, "Free of cost", StringComparison.OrdinalIgnoreCase)) catRaw = "Free";
            if (Enum.TryParse<CostCategory>(catRaw, true, out var cc))
                q = q.Where(f => f.CostCategory == cc);
        }

        if (active.HasValue)
            q = q.Where(f => f.IsActive == active.Value);

        var total = await q.CountAsync(ct);
        var list = await q.OrderBy(f => f.Code)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);

        return new PagedResult<AdminFoodDto>(list.Select(ToFoodDto).ToList(), total, page, pageSize);
    }

    private async Task<(string Name, CostCategory CostCategory, decimal Price, List<string> DietTypes, List<FoodSubItemDto> Items)>
        ValidateFoodAsync(SaveAdminFoodRequest req, int? editingId, CancellationToken ct)
    {
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) throw new AppException("Food name is required.");

        var catRaw = (req.CostCategory ?? "").Trim();
        if (string.Equals(catRaw, "Free of cost", StringComparison.OrdinalIgnoreCase)) catRaw = "Free";
        if (!Enum.TryParse<CostCategory>(catRaw, true, out var costCat))
            throw new AppException("Select a valid cost category (Free of cost, Payable, or Subsidized).");

        if (await _db.FoodItems.AnyAsync(f => f.Name.ToLower() == name.ToLower() && f.CostCategory == costCat && f.Id != editingId, ct))
            throw new AppException($"Food '{name}' already exists in {Labels.Division(costCat)}.");

        decimal price = 0m;
        if (costCat != CostCategory.Free)
        {
            if (!req.Price.HasValue || req.Price.Value <= 0)
                throw new AppException("Price must be greater than 0.");
            price = req.Price.Value;
        }

        if (req.CaloriesPerUnit < 0) throw new AppException("Calories must be 0 or greater.");

        var dietTypes = (req.DietTypes ?? new())
            .Select(d => d?.Trim() ?? "")
            .Where(d => d.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (dietTypes.Count == 0) throw new AppException("Select at least one suitable diet type.");

        var knownDiets = await _db.DietTypes.AsNoTracking().Select(d => d.Name).Distinct().ToListAsync(ct);
        var validDiets = new List<string>();
        foreach (var dt in dietTypes)
        {
            var canonical = knownDiets.FirstOrDefault(k => string.Equals(k, dt, StringComparison.OrdinalIgnoreCase))
                ?? throw new AppException($"Unknown diet type '{dt}'.");
            if (!validDiets.Contains(canonical)) validDiets.Add(canonical);
        }

        if (req.Items == null || req.Items.Count == 0)
            throw new AppException("Add at least one item.");
        if (req.IsCombo == false && req.Items.Count != 1)
            throw new AppException("A single food must have exactly 1 item.");
        if (req.IsCombo == true && req.Items.Count < 2)
            throw new AppException("A combo food must have at least 2 items.");

        var validItems = new List<FoodSubItemDto>();
        var seenNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var idx = 0; idx < req.Items.Count; idx++)
        {
            var raw = req.Items[idx];
            var itemName = (raw.ItemName ?? "").Trim();
            if (itemName.Length == 0) throw new AppException("Every item row requires an item name.");
            if (!seenNames.Add(itemName)) throw new AppException($"Duplicate item '{itemName}' inside the same food.");
            if (raw.Quantity <= 0) throw new AppException($"Quantity for '{itemName}' must be greater than 0.");
            var unit = (raw.Unit ?? "").Trim();
            if (!AllowedUnits.Contains(unit)) throw new AppException($"Unit for '{itemName}' must be pcs, g, or ml.");
            validItems.Add(new FoodSubItemDto(itemName, raw.Quantity, unit, idx));
        }

        return (name, costCat, price, validDiets, validItems);
    }

    private async Task<int> NextFoodNumberAsync(CancellationToken ct)
    {
        var codes = await _db.FoodItems.AsNoTracking().Select(f => f.Code).ToListAsync(ct);
        var max = 0;
        foreach (var c in codes)
            if (c.Length >= 2 && (c[0] == 'F' || c[0] == 'f') && int.TryParse(c[1..], out var n) && n > max)
                max = n;
        return max + 1;
    }

    public async Task<AdminFoodDto> CreateFoodAsync(SaveAdminFoodRequest req, CancellationToken ct) =>
        (await CreateFoodsBatchAsync(new CreateFoodsBatchRequest(new List<SaveAdminFoodRequest> { req }), ct))[0];

    public async Task<List<AdminFoodDto>> CreateFoodsBatchAsync(CreateFoodsBatchRequest req, CancellationToken ct)
    {
        if (req.Foods == null || req.Foods.Count < 1 || req.Foods.Count > 2)
            throw new AppException("Provide 1 or 2 foods to create.");

        var validated = new List<(SaveAdminFoodRequest Req, (string Name, CostCategory CostCategory, decimal Price, List<string> DietTypes, List<FoodSubItemDto> Items) Data)>();
        foreach (var item in req.Foods)
            validated.Add((item, await ValidateFoodAsync(item, null, ct)));

        if (validated.Count == 2 &&
            string.Equals(validated[0].Data.Name, validated[1].Data.Name, StringComparison.OrdinalIgnoreCase) &&
            validated[0].Data.CostCategory == validated[1].Data.CostCategory)
        {
            throw new AppException($"Both entries cannot have the same food name '{validated[1].Data.Name}' and cost category '{Labels.Division(validated[1].Data.CostCategory)}'.");
        }

        for (var attempt = 0; attempt < 5; attempt++)
        {
            await using var tx = await _db.Database.BeginTransactionAsync(ct);
            var nextNum = await NextFoodNumberAsync(ct);
            var now = DateTime.UtcNow;
            var created = new List<FoodItem>();

            for (var idx = 0; idx < validated.Count; idx++)
            {
                var (itemReq, v) = validated[idx];
                var food = new FoodItem
                {
                    Code = $"F{nextNum + idx:000}",
                    Name = v.Name,
                    CostCategory = v.CostCategory,
                    Price = v.Price,
                    CaloriesPerUnit = itemReq.CaloriesPerUnit,
                    IsActive = itemReq.IsActive,
                    UpdatedAtUtc = now
                };
                foreach (var dt in v.DietTypes) food.DietTypes.Add(new FoodItemDietType { DietTypeName = dt });
                foreach (var it in v.Items) food.Items.Add(new FoodEntryItem { ItemName = it.ItemName, Quantity = it.Quantity, Unit = it.Unit, SortOrder = it.SortOrder });

                _db.FoodItems.Add(food);
                created.Add(food);
                await _audit.LogAsync("Food added", $"{food.Code} ({food.Name})", ct: ct);
            }

            try
            {
                await _db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                return created.Select(ToFoodDto).ToList();
            }
            catch (DbUpdateException) when (attempt < 4)
            {
                await tx.RollbackAsync(ct);
                if (_db is DbContext dbCtx) dbCtx.ChangeTracker.Clear();
            }
        }

        throw new AppException("Could not generate a unique Food ID or duplicate (Food name, Cost category).");
    }

    public async Task<AdminFoodDto> UpdateFoodAsync(int id, SaveAdminFoodRequest req, CancellationToken ct)
    {
        var food = await _db.FoodItems
            .Include(f => f.Items)
            .Include(f => f.DietTypes)
            .FirstOrDefaultAsync(f => f.Id == id, ct)
            ?? throw new AppException("Food item not found.", 404);

        var isCombo = food.Items.Count >= 2;
        var v = await ValidateFoodAsync(req with { IsCombo = isCombo }, id, ct);
        var wasActive = food.IsActive;

        food.Name = v.Name;
        food.CostCategory = v.CostCategory;
        food.Price = v.Price;
        food.CaloriesPerUnit = req.CaloriesPerUnit;
        food.IsActive = req.IsActive;
        food.UpdatedAtUtc = DateTime.UtcNow;

        food.DietTypes.Clear();
        foreach (var dt in v.DietTypes) food.DietTypes.Add(new FoodItemDietType { FoodItemId = food.Id, DietTypeName = dt });

        _db.FoodEntryItems.RemoveRange(food.Items);
        food.Items.Clear();
        foreach (var it in v.Items)
            food.Items.Add(new FoodEntryItem { FoodId = food.Id, ItemName = it.ItemName, Quantity = it.Quantity, Unit = it.Unit, SortOrder = it.SortOrder });

        await _audit.LogAsync("Food edited", $"{food.Code} ({food.Name})", ct: ct);
        if (wasActive != req.IsActive)
            await _audit.LogAsync(req.IsActive ? "Food activated" : "Food deactivated", $"{food.Code} ({food.Name})", ct: ct);

        await _db.SaveChangesAsync(ct);
        return ToFoodDto(food);
    }
}
