using Microsoft.EntityFrameworkCore;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Common;

/// <summary>Which wards a user may see. Doctors / nurses: their assigned wards. Everyone else: all wards.</summary>
public static class Scope
{
    public static async Task<List<int>?> WardIdsAsync(IAppDbContext db, ICurrentUser me, CancellationToken ct = default)
    {
        if (me.Role == UserRole.Nurse)
            return await db.UserWards.Where(w => w.UserId == me.Id).OrderBy(w => w.WardId).Select(w => w.WardId).Take(1).ToListAsync(ct);
        if (me.Role == UserRole.Doctor)
            return await db.UserWards.Where(w => w.UserId == me.Id).Select(w => w.WardId).ToListAsync(ct);
        return null; // null = unrestricted
    }
}
