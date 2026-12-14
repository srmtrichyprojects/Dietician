using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Common;

public static class Notify
{
    public static void ToRole(IAppDbContext db, UserRole role, string title, string body, string kind, int? refId = null, int? wardId = null) =>
        db.Notifications.Add(new Notification { Role = role, Title = title, Body = body, Kind = kind, RefId = refId, WardId = wardId });

    public static void ToUser(IAppDbContext db, int userId, string title, string body, string kind, int? refId = null) =>
        db.Notifications.Add(new Notification { UserId = userId, Title = title, Body = body, Kind = kind, RefId = refId });
}
