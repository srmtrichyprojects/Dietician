using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Infrastructure.Services;

public class JwtOptions
{
    public const string Section = "Jwt";
    public string Issuer { get; set; } = "NutriCare";
    public string Audience { get; set; } = "NutriCare.Web";
    public string Key { get; set; } = "";
    public int ExpiryHours { get; set; } = 8;
}

public class BcryptPasswordHasher : IPasswordHasher
{
    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, 11);
    public bool Verify(string password, string hash)
    {
        try { return BCrypt.Net.BCrypt.Verify(password, hash); } catch { return false; }
    }
}

public class JwtTokenService : ITokenService
{
    private readonly JwtOptions _o;
    public JwtTokenService(IOptions<JwtOptions> o) { _o = o.Value; }

    public (string Token, DateTime ExpiresAtUtc) Create(AppUser user)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Role, user.Role.ToString())
        };
        return Sign(claims);
    }

    public (string Token, DateTime ExpiresAtUtc) CreatePatient(Patient patient)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, patient.Id.ToString()),
            new("patient_id", patient.Id.ToString()),
            new(ClaimTypes.Name, patient.Name),
            new("uhid", patient.Uhid),
            new(ClaimTypes.Role, UserRole.Patient.ToString())
        };
        return Sign(claims);
    }

    private (string Token, DateTime ExpiresAtUtc) Sign(List<Claim> claims)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_o.Key));
        var exp = DateTime.UtcNow.AddHours(_o.ExpiryHours);
        var jwt = new JwtSecurityToken(_o.Issuer, _o.Audience, claims, expires: exp,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return (new JwtSecurityTokenHandler().WriteToken(jwt), exp);
    }
}

/// <summary>No SMTP configured: the one-time password is written to the API console / log. Replace with an e-mail / SMS sender in production.</summary>
public class LogOtpSender : IOtpSender
{
    private readonly ILogger<LogOtpSender> _log;
    public LogOtpSender(ILogger<LogOtpSender> log) { _log = log; }

    public Task SendAsync(AppUser user, string otp)
    {
        _log.LogWarning("PASSWORD RESET OTP for {Email}: {Otp} (valid 10 minutes)", user.Email, otp);
        return Task.CompletedTask;
    }
}
