using NutriCare.Domain.Common;
using NutriCare.Domain.Enums;

namespace NutriCare.Domain.Entities;

public class AppUser : BaseEntity
{
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; }
    public string Department { get; set; } = "";
    public string Designation { get; set; } = "";
    public string HospitalId { get; set; } = "";
    public string? RegistrationNo { get; set; }
    public string Phone { get; set; } = "";
    public bool OnDuty { get; set; } = true;
    public bool IsActive { get; set; } = true;

    // brute-force protection
    public int FailedLoginAttempts { get; set; }
    public DateTime? LockoutEndUtc { get; set; }
    public DateTime? LastLoginUtc { get; set; }

    public ICollection<UserWard> Wards { get; set; } = new List<UserWard>();

    public string Initials
    {
        get
        {
            var parts = FullName.Replace("Dr.", "").Split(' ', StringSplitOptions.RemoveEmptyEntries);
            return parts.Length == 0 ? "?" : string.Concat(parts.Take(2).Select(p => char.ToUpperInvariant(p[0])));
        }
    }
}

/// <summary>Wards a doctor / nurse is responsible for.</summary>
public class UserWard
{
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public int WardId { get; set; }
    public Ward Ward { get; set; } = null!;
}

public class PasswordResetRequest : BaseEntity
{
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string OtpHash { get; set; } = "";
    public DateTime ExpiresAtUtc { get; set; }
    public int Attempts { get; set; }
    public bool Used { get; set; }
}

public class AuditLog : BaseEntity
{
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
    public int? UserId { get; set; }
    public string UserName { get; set; } = "";
    public string StaffId { get; set; } = "";
    public string Role { get; set; } = "";
    public string Action { get; set; } = "";
    public string Details { get; set; } = "";
    public int? PatientId { get; set; }
    public string? PatientUhid { get; set; }
}

public class Notification : BaseEntity
{
    public int? UserId { get; set; }            // specific user, or
    public UserRole? Role { get; set; }         // everybody with this role
    public int? WardId { get; set; }            // optional ward scoping
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string Kind { get; set; } = "info";  // order | query | delivery | info
    public int? RefId { get; set; }
    public bool IsRead { get; set; }
}
