using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Application.Queries;

using NutriCare.Domain.Enums;

namespace NutriCare.Application.Notifications;

public record NotificationDto(int Id, string Title, string Body, string Kind, int? RefId, bool IsRead, DateTime CreatedAtUtc);
public record NotificationFeedDto(int Unread, int PendingQueries, int PendingSensory, List<NotificationDto> Items);

public interface INotificationService
{
    Task<NotificationFeedDto> FeedAsync(CancellationToken ct);
    Task MarkReadAsync(int id, CancellationToken ct);
    Task MarkAllReadAsync(CancellationToken ct);
}

/// <summary>The UI polls <see cref="FeedAsync"/> every ~15 seconds.</summary>
public class NotificationService : INotificationService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    public NotificationService(IAppDbContext db, ICurrentUser me) { _db = db; _me = me; }

    private async Task<IQueryable<Domain.Entities.Notification>> MineAsync(CancellationToken ct)
    {
        var scope = await Scope.WardIdsAsync(_db, _me, ct);
        var all = scope == null;
        var ids = scope ?? new List<int>();
        var myId = _me.Id;
        var myRole = _me.Role;
        return _db.Notifications.Where(n =>
            n.UserId == myId ||
            (n.UserId == null && n.Role == myRole && (n.WardId == null || all || ids.Contains(n.WardId.Value))));
    }

    public async Task<NotificationFeedDto> FeedAsync(CancellationToken ct)
    {
        var mine = await MineAsync(ct);
        var unread = await mine.CountAsync(n => !n.IsRead, ct);
        var items = await mine.OrderByDescending(n => n.CreatedAt).Take(30)
            .Select(n => new NotificationDto(n.Id, n.Title, n.Body, n.Kind, n.RefId, n.IsRead, n.CreatedAt)).ToListAsync(ct);
        // number of chats waiting for this user's reply (shown as the badge on "Queries")
        var pending = (await QueryRules.InboxAsync(_db, _me, true, ct)).Count;
        // Dietitian only: number of today's (IST) prepared Oral meal slots awaiting dietitian approval
        var pendingSensory = 0;
        if (_me.Role == UserRole.Dietitian)
        {
            var today = OrderRules.Today();
            var preparedOral = await _db.MealTrackings
                .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems)
                .Where(m => m.DietOrder.Mode == FeedingMode.Oral && m.Stage >= MealStage.Prepared && (m.DietOrder.IsActive || m.PreparedAtUtc != null))
                .ToListAsync(ct);
            var preparedSlots = preparedOral
                .Where(m => m.DietOrder.StartDate.AddDays(m.Day - 1) == today
                    && m.DietOrder.PlanItems.Any(i => i.DayNumber == m.Day && i.Slot == m.Slot))
                .Select(m => m.Slot)
                .Distinct()
                .ToList();
            if (preparedSlots.Count > 0)
            {
                var approvedSlots = await _db.SensoryApprovals
                    .Where(a => a.Date == today)
                    .Select(a => a.Slot)
                    .Distinct()
                    .ToListAsync(ct);
                pendingSensory = preparedSlots.Count(s => !approvedSlots.Contains(s));
            }
        }
        return new NotificationFeedDto(unread, pending, pendingSensory, items);
    }

    public async Task MarkReadAsync(int id, CancellationToken ct)
    {
        var n = await (await MineAsync(ct)).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (n == null) return;
        n.IsRead = true;
        await _db.SaveChangesAsync(ct);
    }

    public async Task MarkAllReadAsync(CancellationToken ct)
    {
        var list = await (await MineAsync(ct)).Where(n => !n.IsRead).ToListAsync(ct);
        foreach (var n in list) n.IsRead = true;
        await _db.SaveChangesAsync(ct);
    }
}
