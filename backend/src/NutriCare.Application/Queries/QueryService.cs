using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Queries;

/// <summary>One chat thread. For a patient query: UHID / name of the patient. For a Transport ward query: Uhid is empty and PatientName is the ward.</summary>
public record QueryItemDto(
    int Id, string Code, int? PatientId, string Uhid, string PatientName, string IpNo, string Department, string Ward,
    string Text, string LastFromName, string FromRole, string ToRole, string PeerRole, string Status, bool AwaitingMe, DateTime LastAtUtc, int Messages);

public record QueryMessageDto(int Id, string SenderName, string SenderRole, string Text, DateTime SentAtUtc, bool Mine);
public record QueryDetailDto(QueryItemDto Query, List<QueryMessageDto> Messages);
/// <summary>PatientId for patient queries; WardId for Transport → Nurse (ward) queries; neither for Transport → Kitchen.</summary>
public record CreateQueryRequest(int? PatientId, int? WardId, UserRole ToRole, string Text);
public record ReplyRequest(string Text);

public interface IQueryService
{
    Task<List<QueryItemDto>> ListAsync(CancellationToken ct);
    Task<QueryDetailDto> GetAsync(int id, CancellationToken ct);
    Task<QueryDetailDto> CreateAsync(CreateQueryRequest req, CancellationToken ct);
    Task<QueryDetailDto> ReplyAsync(int id, ReplyRequest req, CancellationToken ct);
}

/// <summary>Who may raise a query to whom, and which chat threads a user can see (the patient's own doctor / dietitian, the ward's nurses, whole Kitchen / Transport team).</summary>
public static class QueryRules
{
    /// <summary>Roles a user may start a query with. (Replies are always allowed inside an existing thread.)</summary>
    public static readonly Dictionary<UserRole, UserRole[]> Recipients = new()
    {
        [UserRole.Doctor]    = new[] { UserRole.Dietitian, UserRole.Nurse },
        [UserRole.Dietitian] = new[] { UserRole.Doctor, UserRole.Nurse, UserRole.Kitchen },
        [UserRole.Nurse]     = new[] { UserRole.Doctor, UserRole.Dietitian, UserRole.Transport },
        [UserRole.Kitchen]   = new[] { UserRole.Dietitian, UserRole.Transport },
        [UserRole.Transport] = new[] { UserRole.Nurse, UserRole.Kitchen },
    };

    /// <summary>Nurse ↔ Transport queries are about a ward (no patient).</summary>
    public static bool IsWardPair(UserRole a, UserRole b) => (a == UserRole.Nurse && b == UserRole.Transport) || (a == UserRole.Transport && b == UserRole.Nurse);
    /// <summary>Kitchen ↔ Transport queries are plain text (no patient, no ward).</summary>
    public static bool IsGeneralPair(UserRole a, UserRole b) => (a == UserRole.Kitchen && b == UserRole.Transport) || (a == UserRole.Transport && b == UserRole.Kitchen);

    /// <summary>patientId → (doctor who ordered, dietitian assigned) on the patient's latest order.</summary>
    public static async Task<Dictionary<int, (int? Doctor, int? Dietitian)>> OwnersAsync(IAppDbContext db, IEnumerable<int> patientIds, CancellationToken ct)
    {
        var ids = patientIds.Distinct().ToList();
        var rows = await db.DietOrders.Where(o => ids.Contains(o.PatientId)).OrderBy(o => o.Id)
            .Select(o => new { o.PatientId, o.OrderedByDoctorId, o.AssignedDietitianId }).ToListAsync(ct);
        var map = new Dictionary<int, (int?, int?)>();
        foreach (var r in rows) map[r.PatientId] = (r.OrderedByDoctorId, r.AssignedDietitianId);   // latest order wins
        return map;
    }

    /// <summary>Is this thread one the current user is part of (role + patient / ward scope)?</summary>
    public static bool Visible(Query q, ICurrentUser me, List<int> myWards, Dictionary<int, (int? Doctor, int? Dietitian)> owners)
    {
        if (q.FromRole != me.Role && q.ToRole != me.Role) return false;
        owners.TryGetValue(q.PatientId ?? 0, out var o);
        return me.Role switch
        {
            UserRole.Doctor => q.PatientId != null && (o.Doctor == null || o.Doctor == me.Id),
            UserRole.Dietitian => q.PatientId != null && (o.Dietitian == null || o.Dietitian == me.Id),
            UserRole.Nurse => q.PatientId != null ? myWards.Contains(q.Patient!.WardId) : q.WardId != null && myWards.Contains(q.WardId.Value),
            _ => true                                   // Kitchen / Transport: whole team
        };
    }

    public static IQueryable<Query> WithAll(IAppDbContext db) =>
        db.Queries.Include(x => x.Patient).ThenInclude(p => p!.Ward).ThenInclude(w => w.Department)
                  .Include(x => x.Ward).ThenInclude(w => w!.Department)
                  .Include(x => x.CreatedBy).Include(x => x.Messages).ThenInclude(m => m.Sender);

    /// <summary>All threads of the current user. pendingOnly: only those waiting for the user's reply.</summary>
    public static async Task<List<Query>> InboxAsync(IAppDbContext db, ICurrentUser me, bool pendingOnly, CancellationToken ct)
    {
        var q = WithAll(db).Where(x => x.FromRole == me.Role || x.ToRole == me.Role);
        if (pendingOnly) q = q.Where(x => x.Status == QueryStatus.Pending && x.ToRole == me.Role);
        var list = await q.ToListAsync(ct);
        var wards = await Scope.WardIdsAsync(db, me, ct) ?? new List<int>();
        var owners = await OwnersAsync(db, list.Where(x => x.PatientId != null).Select(x => x.PatientId!.Value), ct);
        return list.Where(x => Visible(x, me, wards, owners)).ToList();
    }
}

/// <summary>Posting into a patient's (or ward's) chat: the same patient + same pair of roles always continues one thread.</summary>
public static class QueryThreads
{
    /// <summary>New query from the raise form / workflow. Joins the existing thread when there is one.</summary>
    public static async Task<Query> RaiseAsync(IAppDbContext db, int senderId, UserRole sender, UserRole to, int? patientId, int? wardId, string text, CancellationToken ct)
    {
        var q = await db.Queries.Include(x => x.Messages)
            .Where(x => x.PatientId == patientId && x.WardId == wardId &&
                        ((x.FromRole == sender && x.ToRole == to) || (x.FromRole == to && x.ToRole == sender)))
            .OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
        if (q == null)
        {
            q = new Query { PatientId = patientId, WardId = wardId, CreatedById = senderId, FromRole = sender, ToRole = to, Text = text };
            db.Queries.Add(q);
        }
        else if (q.FromRole == sender) q.Status = QueryStatus.Pending;                     // follow-up from the asker
        else if (q.Status == QueryStatus.Pending) q.Status = QueryStatus.Answered;         // the awaited person answers through the form
        else { q.FromRole = sender; q.ToRole = to; q.Status = QueryStatus.Pending; }       // the other side starts a new question
        Add(q, senderId, sender, text);
        return q;
    }

    /// <summary>Reply typed inside the chat.</summary>
    public static void Reply(Query q, int senderId, UserRole sender, string text)
    {
        q.Status = sender == q.ToRole ? QueryStatus.Answered : QueryStatus.Pending;
        Add(q, senderId, sender, text);
    }

    private static void Add(Query q, int senderId, UserRole sender, string text)
    {
        q.LastActivityAt = DateTime.UtcNow;
        q.Messages.Add(new QueryMessage { SenderId = senderId, SenderRole = sender, Text = text });
    }
}

public class QueryService : IQueryService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    private readonly IAuditLogger _audit;
    public QueryService(IAppDbContext db, ICurrentUser me, IAuditLogger audit) { _db = db; _me = me; _audit = audit; }

    private QueryItemDto ToItem(Query q)
    {
        var last = q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id).LastOrDefault();
        var peer = q.FromRole == _me.Role ? q.ToRole : q.FromRole;
        var ward = q.Patient?.Ward ?? q.Ward;
        return new(
            q.Id, $"Q-{q.Id:000}", q.PatientId, q.Patient?.Uhid ?? "", q.Patient?.Name ?? (ward != null ? $"{ward.Name} (ward query)" : "General query"),
            q.Patient?.IpNo ?? "", ward?.Department.Name ?? "", ward?.Name ?? "",
            last?.Text ?? q.Text, last?.Sender.FullName ?? q.CreatedBy.FullName, q.FromRole.ToString(), q.ToRole.ToString(), peer.ToString(),
            q.Status.ToString(), q.Status == QueryStatus.Pending && q.ToRole == _me.Role, q.LastActivityAt, q.Messages.Count);
    }

    /// <summary>Every thread of the current user (both the ones raised by them and addressed to them). Open ones first, answered ones below.</summary>
    public async Task<List<QueryItemDto>> ListAsync(CancellationToken ct)
    {
        var list = await QueryRules.InboxAsync(_db, _me, false, ct);
        return list.OrderBy(x => x.Status == QueryStatus.Answered ? 1 : 0).ThenByDescending(x => x.LastActivityAt).Select(ToItem).ToList();
    }

    private async Task<Query> LoadAsync(int id, CancellationToken ct)
    {
        var q = await QueryRules.WithAll(_db).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException("Query not found.", 404);
        var wards = await Scope.WardIdsAsync(_db, _me, ct) ?? new List<int>();
        var owners = await QueryRules.OwnersAsync(_db, q.PatientId == null ? Array.Empty<int>() : new[] { q.PatientId.Value }, ct);
        if (!QueryRules.Visible(q, _me, wards, owners)) throw new AppException("You cannot access this query.", 403);
        return q;
    }

    private QueryDetailDto ToDetail(Query q) => new(ToItem(q),
        q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id)
            .Select(m => new QueryMessageDto(m.Id, m.Sender.FullName, m.SenderRole.ToString(), m.Text, m.CreatedAt, m.SenderId == _me.Id)).ToList());

    public async Task<QueryDetailDto> GetAsync(int id, CancellationToken ct) => ToDetail(await LoadAsync(id, ct));

    public async Task<QueryDetailDto> CreateAsync(CreateQueryRequest req, CancellationToken ct)
    {
        var text = req.Text?.Trim() ?? "";
        if (text.Length == 0) throw new AppException("Type your query first.");
        if (!QueryRules.Recipients.TryGetValue(_me.Role, out var allowed) || !allowed.Contains(req.ToRole))
            throw new AppException("You cannot send a query to that role.");

        int? patientId = null, wardId = null;
        if (QueryRules.IsWardPair(_me.Role, req.ToRole))
        {
            if (req.WardId == null || !await _db.Wards.AnyAsync(w => w.Id == req.WardId, ct)) throw new AppException("Select the department and ward.");
            if (_me.Role == UserRole.Nurse)
            {
                var mine = await Scope.WardIdsAsync(_db, _me, ct) ?? new List<int>();
                if (!mine.Contains(req.WardId.Value)) throw new AppException("Select one of your own wards.", 403);
            }
            wardId = req.WardId;
        }
        else if (QueryRules.IsGeneralPair(_me.Role, req.ToRole)) { }
        else
        {
            var pat = await _db.Patients.FirstOrDefaultAsync(p => p.Id == req.PatientId, ct)
                      ?? throw new AppException("Select a valid patient (UHID or name).", 404);
            if (_me.Role == UserRole.Nurse)
            {
                var mine = await Scope.WardIdsAsync(_db, _me, ct) ?? new List<int>();
                if (!mine.Contains(pat.WardId)) throw new AppException("Select a patient in your own ward.", 403);
            }
            patientId = pat.Id;
        }

        var q = await QueryThreads.RaiseAsync(_db, _me.Id, _me.Role, req.ToRole, patientId, wardId, text, ct);
        await _audit.LogAsync("QueryRaised", $"To {req.ToRole}: {text}", patientId, ct: ct);
        await _db.SaveChangesAsync(ct);
        return ToDetail(await LoadAsync(q.Id, ct));
    }

    public async Task<QueryDetailDto> ReplyAsync(int id, ReplyRequest req, CancellationToken ct)
    {
        var text = req.Text?.Trim() ?? "";
        if (text.Length == 0) throw new AppException("Type your response first.");
        var q = await LoadAsync(id, ct);
        QueryThreads.Reply(q, _me.Id, _me.Role, text);
        await _audit.LogAsync("QueryReplied", $"Query #{q.Id}: {text}", q.PatientId, q.Patient?.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
        return ToDetail(await LoadAsync(id, ct));
    }
}
