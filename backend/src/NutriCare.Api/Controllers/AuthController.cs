using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NutriCare.Application.Auth;
using NutriCare.Domain.Enums;

namespace NutriCare.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _auth;
    public AuthController(IAuthService auth) { _auth = auth; }

    private const string StaffRoles =
        nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," +
        nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin);

    [HttpPost("login")]
    public async Task<LoginResponse> Login(LoginRequest req, CancellationToken ct) => await _auth.LoginAsync(req, ct);

    [HttpPost("patient-login")]
    public async Task<LoginResponse> PatientLogin(PatientLoginRequest req, CancellationToken ct) => await _auth.PatientLoginAsync(req, ct);

    /// <summary>Always returns 200 so that nobody can find out which e-mails exist.</summary>
    [HttpPost("forgot-password")]
    public async Task<IActionResult> Forgot(ForgotPasswordRequest req, CancellationToken ct)
    {
        await _auth.ForgotPasswordAsync(req, ct);
        return Ok(new { message = "If the account exists, a one-time code has been sent." });
    }

    [HttpPost("verify-otp")]
    public async Task<IActionResult> Verify(VerifyOtpRequest req, CancellationToken ct)
    {
        await _auth.VerifyOtpAsync(req, ct);
        return Ok(new { valid = true });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> Reset(ResetPasswordRequest req, CancellationToken ct)
    {
        await _auth.ResetPasswordAsync(req, ct);
        return Ok(new { message = "Password updated. Please sign in." });
    }

    [Authorize(Roles = StaffRoles), HttpPost("change-password")]
    public async Task<IActionResult> Change(ChangePasswordRequest req, CancellationToken ct)
    {
        await _auth.ChangePasswordAsync(req, ct);
        return Ok(new { message = "Password updated successfully." });
    }

    [Authorize(Roles = StaffRoles), HttpGet("me")]
    public async Task<UserDto> Me(CancellationToken ct) => await _auth.MeAsync(ct);

    public record DutyRequest(bool OnDuty);

    [Authorize(Roles = StaffRoles), HttpPut("duty")]
    public async Task<UserDto> Duty(DutyRequest req, CancellationToken ct) => await _auth.SetDutyAsync(req.OnDuty, ct);

    [Authorize, HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await _auth.LogoutAsync(ct);
        return NoContent();
    }
}
