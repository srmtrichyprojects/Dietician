using Microsoft.EntityFrameworkCore;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Common;

public class AuditLogger : IAuditLogger
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;

    public AuditLogger(IAppDbContext db, ICurrentUser me) { _db = db; _me = me; }

    public async Task LogAsync(string action, string details, int? patientId = null, string? patientUhid = null, AppUser? actor = null, CancellationToken ct = default, Patient? patientActor = null)
    {
        int? userId = actor?.Id ?? (_me.Id > 0 ? _me.Id : null);
        string userName = actor?.FullName ?? "";
        string staffId = actor?.HospitalId ?? "";
        string role = actor?.Role.ToString() ?? (_me.Role != 0 ? _me.Role.ToString() : "");

        if (patientActor != null)
        {
            userId = null;
            userName = patientActor.Name;
            staffId = patientActor.Uhid;
            role = nameof(UserRole.Patient);
            patientId ??= patientActor.Id;
            patientUhid ??= patientActor.Uhid;
        }
        else if (actor == null && _me.Role == UserRole.Patient && _me.PatientId > 0)
        {
            var pat = await _db.Patients.AsNoTracking()
                .Where(x => x.Id == _me.PatientId)
                .Select(x => new { x.Id, x.Name, x.Uhid })
                .FirstOrDefaultAsync(ct);
            if (pat != null)
            {
                userId = null;
                userName = pat.Name;
                staffId = pat.Uhid;
                role = nameof(UserRole.Patient);
                patientId ??= pat.Id;
                patientUhid ??= pat.Uhid;
            }
        }
        else if (actor == null && userId.HasValue)
        {
            var u = await _db.Users.AsNoTracking()
                .Where(x => x.Id == userId.Value)
                .Select(x => new { x.FullName, x.HospitalId, x.Role })
                .FirstOrDefaultAsync(ct);
            if (u != null)
            {
                userName = u.FullName;
                staffId = u.HospitalId;
                role = u.Role.ToString();
            }
        }

        if (patientId.HasValue && string.IsNullOrWhiteSpace(patientUhid))
        {
            patientUhid = await _db.Patients.AsNoTracking()
                .Where(p => p.Id == patientId.Value)
                .Select(p => p.Uhid)
                .FirstOrDefaultAsync(ct);
        }

        _db.AuditLogs.Add(new AuditLog
        {
            TimestampUtc = DateTime.UtcNow,
            UserId = userId,
            UserName = userName,
            StaffId = staffId,
            Role = role,
            Action = action,
            Details = details,
            PatientId = patientId,
            PatientUhid = patientUhid
        });
    }
}
