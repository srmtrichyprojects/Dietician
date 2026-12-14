using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Auth;

public interface IAuthService
{
    Task<LoginResponse> LoginAsync(LoginRequest req, CancellationToken ct);
    Task<LoginResponse> PatientLoginAsync(PatientLoginRequest req, CancellationToken ct);
    Task ForgotPasswordAsync(ForgotPasswordRequest req, CancellationToken ct);
    Task VerifyOtpAsync(VerifyOtpRequest req, CancellationToken ct);
    Task ResetPasswordAsync(ResetPasswordRequest req, CancellationToken ct);
    Task ChangePasswordAsync(ChangePasswordRequest req, CancellationToken ct);
    Task<UserDto> MeAsync(CancellationToken ct);
    Task<UserDto> SetDutyAsync(bool onDuty, CancellationToken ct);
    Task LogoutAsync(CancellationToken ct);
}

public class AuthService : IAuthService
{
    private const int MaxAttempts = 5;
    private static readonly TimeSpan LockFor = TimeSpan.FromMinutes(15);
    private readonly IAppDbContext _db;
    private readonly IPasswordHasher _hasher;
    private readonly ITokenService _tokens;
    private readonly IOtpSender _otp;
    private readonly ICurrentUser _me;
    private readonly IAuditLogger _audit;

    public AuthService(IAppDbContext db, IPasswordHasher hasher, ITokenService tokens, IOtpSender otp, ICurrentUser me, IAuditLogger audit)
    { _db = db; _hasher = hasher; _tokens = tokens; _otp = otp; _me = me; _audit = audit; }

    public static UserDto ToDto(AppUser u) => new(
        u.Id, u.FullName, u.Email, u.Role.ToString(), u.Initials, u.Designation, u.HospitalId, u.RegistrationNo, u.Phone, u.OnDuty,
        (u.Role == UserRole.Nurse ? u.Wards.OrderBy(w => w.WardId).Take(1) : u.Wards.OrderBy(w => w.Ward.Name))
            .Select(w => new WardDto(w.WardId, w.Ward.Name, w.Ward.Department.Name)).ToList());

    private IQueryable<AppUser> UsersWithWards() =>
        _db.Users.Include(u => u.Wards).ThenInclude(w => w.Ward).ThenInclude(w => w.Department);

    public async Task<LoginResponse> LoginAsync(LoginRequest req, CancellationToken ct)
    {
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        if (email.Length == 0 || string.IsNullOrEmpty(req.Password))
            throw new AppException("Enter your email and password.");

        var user = await UsersWithWards().FirstOrDefaultAsync(u => u.Email == email, ct);
        const string bad = "Incorrect email or password.";
        if (user == null || !user.IsActive) throw new AppException(bad, 401);

        if (user.LockoutEndUtc.HasValue && user.LockoutEndUtc > DateTime.UtcNow)
        {
            var mins = (int)Math.Ceiling((user.LockoutEndUtc.Value - DateTime.UtcNow).TotalMinutes);
            throw new AppException($"Account locked after too many failed attempts. Try again in {mins} minute(s).", 423);
        }

        if (!_hasher.Verify(req.Password, user.PasswordHash))
        {
            user.FailedLoginAttempts++;
            if (user.FailedLoginAttempts >= MaxAttempts)
            {
                user.LockoutEndUtc = DateTime.UtcNow.Add(LockFor);
                user.FailedLoginAttempts = 0;
            }
            await _audit.LogAsync("LoginFailed", email, actor: user, ct: ct);
            await _db.SaveChangesAsync(ct);
            throw new AppException(bad, 401);
        }

        user.FailedLoginAttempts = 0;
        user.LockoutEndUtc = null;
        user.LastLoginUtc = DateTime.UtcNow;
        await _audit.LogAsync("Login", email, actor: user, ct: ct);
        await _db.SaveChangesAsync(ct);

        var (token, exp) = _tokens.Create(user);
        return new LoginResponse(token, exp, ToDto(user));
    }

    public async Task<LoginResponse> PatientLoginAsync(PatientLoginRequest req, CancellationToken ct)
    {
        var uhid = (req.Uhid ?? "").Trim();
        var dobRaw = (req.DateOfBirth ?? "").Trim();
        if (uhid.Length == 0 || dobRaw.Length == 0)
            throw new AppException("Enter your UHID and date of birth.");

        const string bad = "UHID or date of birth is incorrect";
        var patient = await _db.Patients.FirstOrDefaultAsync(p => p.Uhid.ToLower() == uhid.ToLower(), ct);
        if (patient == null || !patient.IsAdmitted)
            throw new AppException(bad, 401);

        if (patient.LockoutEndUtc.HasValue && patient.LockoutEndUtc > DateTime.UtcNow)
        {
            var mins = (int)Math.Ceiling((patient.LockoutEndUtc.Value - DateTime.UtcNow).TotalMinutes);
            throw new AppException($"Too many failed attempts. Try again in {mins} minute(s).", 423);
        }

        if (!DateOnly.TryParse(dobRaw, out var dob) || patient.DateOfBirth != dob)
        {
            patient.FailedLoginAttempts++;
            if (patient.FailedLoginAttempts >= MaxAttempts)
            {
                patient.LockoutEndUtc = DateTime.UtcNow.Add(LockFor);
                patient.FailedLoginAttempts = 0;
            }
            await _audit.LogAsync("PatientLoginFailed", patient.Uhid, ct: ct, patientActor: patient);
            await _db.SaveChangesAsync(ct);
            throw new AppException(bad, 401);
        }

        patient.FailedLoginAttempts = 0;
        patient.LockoutEndUtc = null;
        patient.LastLoginUtc = DateTime.UtcNow;
        await _audit.LogAsync("Patient logged in", patient.Uhid, ct: ct, patientActor: patient);
        await _db.SaveChangesAsync(ct);

        var (token, exp) = _tokens.CreatePatient(patient);
        var dto = new UserDto(patient.Id, patient.Name, "", UserRole.Patient.ToString(), patient.Initials,
            patient.Uhid, patient.Uhid, patient.IpNo, "", false, new List<WardDto>());
        return new LoginResponse(token, exp, dto);
    }

    public async Task ForgotPasswordAsync(ForgotPasswordRequest req, CancellationToken ct)
    {
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email && u.IsActive, ct);
        if (user == null) return; // never reveal whether an account exists

        var otp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        _db.PasswordResets.Add(new PasswordResetRequest
        {
            UserId = user.Id,
            OtpHash = _hasher.Hash(otp),
            ExpiresAtUtc = DateTime.UtcNow.AddMinutes(10)
        });
        await _db.SaveChangesAsync(ct);
        await _otp.SendAsync(user, otp);
    }

    private async Task<(AppUser user, PasswordResetRequest reset)> FindResetAsync(string email, string otp, CancellationToken ct)
    {
        email = (email ?? "").Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email && u.IsActive, ct);
        const string bad = "Invalid or expired code.";
        if (user == null) throw new AppException(bad);

        var reset = await _db.PasswordResets
            .Where(r => r.UserId == user.Id && !r.Used && r.ExpiresAtUtc > DateTime.UtcNow)
            .OrderByDescending(r => r.Id).FirstOrDefaultAsync(ct);
        if (reset == null || reset.Attempts >= 5) throw new AppException(bad);

        if (!_hasher.Verify(otp ?? "", reset.OtpHash))
        {
            reset.Attempts++;
            await _db.SaveChangesAsync(ct);
            throw new AppException(bad);
        }
        return (user, reset);
    }

    public async Task VerifyOtpAsync(VerifyOtpRequest req, CancellationToken ct) =>
        await FindResetAsync(req.Email, req.Otp, ct);

    public async Task ResetPasswordAsync(ResetPasswordRequest req, CancellationToken ct)
    {
        ValidatePassword(req.NewPassword);
        var (user, reset) = await FindResetAsync(req.Email, req.Otp, ct);
        user.PasswordHash = _hasher.Hash(req.NewPassword);
        user.FailedLoginAttempts = 0;
        user.LockoutEndUtc = null;
        reset.Used = true;
        await _audit.LogAsync("PasswordReset", user.Email, actor: user, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task ChangePasswordAsync(ChangePasswordRequest req, CancellationToken ct)
    {
        ValidatePassword(req.NewPassword);
        var user = await _db.Users.FirstAsync(u => u.Id == _me.Id, ct);
        if (!_hasher.Verify(req.CurrentPassword ?? "", user.PasswordHash))
            throw new AppException("Current password is incorrect.");
        user.PasswordHash = _hasher.Hash(req.NewPassword);
        await _audit.LogAsync("PasswordChanged", user.Email, actor: user, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<UserDto> MeAsync(CancellationToken ct) =>
        ToDto(await UsersWithWards().FirstAsync(u => u.Id == _me.Id, ct));

    public async Task<UserDto> SetDutyAsync(bool onDuty, CancellationToken ct)
    {
        var user = await UsersWithWards().FirstAsync(u => u.Id == _me.Id, ct);
        user.OnDuty = onDuty;
        await _db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task LogoutAsync(CancellationToken ct)
    {
        await _audit.LogAsync("Logout", "", ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    private static void ValidatePassword(string? p)
    {
        if (string.IsNullOrEmpty(p) || p.Length < 8)
            throw new AppException("New password must be at least 8 characters.");
    }
}
