using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Queries;

/// <summary>One chat thread. For a patient query: UHID / name of the patient. For a Transport ward query: Uhid is empty and PatientName is the ward.</summary>
public record QueryItemDto(
    int Id, string Code, int? PatientId, string Uhid, string PatientName, string IpNo, string Department, string Ward,
    string Text, string LastFromName, string FromRole, string ToRole, string PeerRole,
    string FromPersonName, string ToPersonName,
    string Status, bool AwaitingMe, DateTime LastAtUtc, int Messages,
    string? ResolvedByName, DateTime? ResolvedAtUtc, string? Subject = null, bool CanResolve = false);

public record QueryMessageDto(int Id, string SenderName, string SenderRole, string Text, DateTime SentAtUtc, bool Mine);
public record QueryDetailDto(QueryItemDto Query, List<QueryMessageDto> Messages);
/// <summary>PatientId for patient queries; WardId for Transport → Nurse (ward) queries; neither for Transport → Kitchen.</summary>
public record CreateQueryRequest(int? PatientId, int? WardId, UserRole ToRole, string Text, string? Subject = null);
public record ReplyRequest(string Text);

public interface IQueryService
{
    Task<List<QueryItemDto>> ListAsync(CancellationToken ct);
    Task<QueryDetailDto> GetAsync(int id, CancellationToken ct);
    Task<QueryDetailDto> CreateAsync(CreateQueryRequest req, CancellationToken ct);
    Task<QueryDetailDto> ReplyAsync(int id, ReplyRequest req, CancellationToken ct);
    Task<QueryDetailDto> ResolveAsync(int id, CancellationToken ct);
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

    public static UserRole LastSenderRole(Query q) =>
        q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id).LastOrDefault()?.SenderRole ?? q.FromRole;

    public static string TeamLabel(UserRole r) => r switch
    {
        UserRole.Doctor => "Doctor Team",
        UserRole.Dietitian => "Dietitian Team",
        UserRole.Nurse => "Ward Nurses",
        UserRole.Kitchen => "Kitchen Team",
        UserRole.Transport => "Transport Team",
        _ => r.ToString()
    };

    /// <summary>patientId → (doctor who ordered, dietitian assigned) on the patient's latest order.</summary>
    public static async Task<Dictionary<int, (int? Doctor, int? Dietitian, string? DoctorName, string? DietitianName)>> OwnersAsync(IAppDbContext db, IEnumerable<int> patientIds, CancellationToken ct)
    {
        var ids = patientIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.DietOrders
            .Include(o => o.OrderedByDoctor)
            .Include(o => o.AssignedDietitian)
            .Where(o => ids.Contains(o.PatientId))
            .OrderBy(o => o.Id)
            .Select(o => new
            {
                o.PatientId,
                o.OrderedByDoctorId,
                o.AssignedDietitianId,
                DoctorName = o.OrderedByDoctor.FullName,
                DietitianName = o.AssignedDietitian != null ? o.AssignedDietitian.FullName : null
            }).ToListAsync(ct);
        var map = new Dictionary<int, (int?, int?, string?, string?)>();
        foreach (var r in rows) map[r.PatientId] = (r.OrderedByDoctorId, r.AssignedDietitianId, r.DoctorName, r.DietitianName);   // latest order wins
        return map;
    }

    public static async Task<Dictionary<int, string>> WardNursesAsync(IAppDbContext db, IEnumerable<int> wardIds, CancellationToken ct)
    {
        var ids = wardIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.UserWards
            .Where(uw => ids.Contains(uw.WardId) && uw.User.Role == UserRole.Nurse && uw.User.IsActive)
            .OrderBy(uw => uw.User.FullName)
            .Select(uw => new { uw.WardId, uw.User.FullName })
            .ToListAsync(ct);
        return rows.GroupBy(x => x.WardId).ToDictionary(g => g.Key, g => string.Join(", ", g.Select(x => x.FullName).Distinct()));
    }

    /// <summary>Is this thread one the current user is part of (role + patient / ward scope)?</summary>
    public static bool Visible(Query q, ICurrentUser me, List<int> myWards, Dictionary<int, (int? Doctor, int? Dietitian, string? DoctorName, string? DietitianName)> owners)
    {
        if (q.FromRole != me.Role && q.ToRole != me.Role) return false;
        owners.TryGetValue(q.PatientId ?? 0, out var o);
        return me.Role switch
        {
            UserRole.Doctor => q.PatientId != null && (o.Doctor == me.Id || (o.Doctor == null && myWards.Contains(q.Patient!.WardId))),
            UserRole.Dietitian => q.PatientId != null && (o.Dietitian == null || o.Dietitian == me.Id),
            UserRole.Nurse => q.PatientId != null ? myWards.Contains(q.Patient!.WardId) : q.WardId != null && myWards.Contains(q.WardId.Value),
            _ => true                                   // Kitchen / Transport: whole team
        };
    }

    public static IQueryable<Query> WithAll(IAppDbContext db) =>
        db.Queries.Include(x => x.Patient).ThenInclude(p => p!.Ward).ThenInclude(w => w.Department)
                  .Include(x => x.Ward).ThenInclude(w => w!.Department)
                  .Include(x => x.CreatedBy).Include(x => x.ResolvedBy)
                  .Include(x => x.Messages).ThenInclude(m => m.Sender);

    /// <summary>All threads of the current user. pendingOnly: only those waiting for the user's reply.</summary>
    public static async Task<List<Query>> InboxAsync(IAppDbContext db, ICurrentUser me, bool pendingOnly, CancellationToken ct)
    {
        var q = WithAll(db).Where(x => x.FromRole == me.Role || x.ToRole == me.Role);
        if (pendingOnly) q = q.Where(x => x.Status == QueryStatus.Pending);
        var list = await q.ToListAsync(ct);
        var wards = await Scope.WardIdsAsync(db, me, ct) ?? new List<int>();
        var owners = await OwnersAsync(db, list.Where(x => x.PatientId != null).Select(x => x.PatientId!.Value), ct);
        var visible = list.Where(x => Visible(x, me, wards, owners));
        if (pendingOnly)
            visible = visible.Where(x => LastSenderRole(x) != me.Role);
        return visible.ToList();
    }
}

/// <summary>Posting into a patient's (or ward's) chat: the same patient + same pair of roles always continues one thread.</summary>
public static class QueryThreads
{
    /// <summary>New query from the raise form / workflow. Joins the existing thread when there is one.</summary>
    public static async Task<Query> RaiseAsync(IAppDbContext db, int senderId, UserRole sender, UserRole to, int? patientId, int? wardId, string text, CancellationToken ct, string? subject = null)
    {
        var q = await db.Queries.Include(x => x.Messages)
            .Where(x => x.PatientId == patientId && x.WardId == wardId &&
                        ((x.FromRole == sender && x.ToRole == to) || (x.FromRole == to && x.ToRole == sender)))
            .OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
        if (q == null)
        {
            q = new Query { PatientId = patientId, WardId = wardId, CreatedById = senderId, FromRole = sender, ToRole = to, Text = text, Subject = subject };
            db.Queries.Add(q);
        }
        else
        {
            if (q.Status == QueryStatus.Resolved)
            {
                q.FromRole = sender;
                q.ToRole = to;
                q.ResolvedById = null;
                q.ResolvedAtUtc = null;
                if (!string.IsNullOrWhiteSpace(subject)) q.Subject = subject;
            }
            q.Status = QueryStatus.Pending;
        }
        Add(q, senderId, sender, text);
        return q;
    }

    /// <summary>Reply typed inside the chat (query stays Pending until resolved).</summary>
    public static void Reply(Query q, int senderId, UserRole sender, string text)
    {
        q.Status = QueryStatus.Pending;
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

    private static string ResolvePersonName(
        Query q, UserRole role,
        Dictionary<int, (int? Doctor, int? Dietitian, string? DoctorName, string? DietitianName)> owners,
        Dictionary<int, string> wardNurses)
    {
        if (q.CreatedBy.Role == role) return q.CreatedBy.FullName;
        var msgSender = q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id).FirstOrDefault(m => m.SenderRole == role)?.Sender.FullName;
        if (!string.IsNullOrWhiteSpace(msgSender)) return msgSender;

        if (q.PatientId.HasValue && owners.TryGetValue(q.PatientId.Value, out var o))
        {
            if (role == UserRole.Doctor && !string.IsNullOrWhiteSpace(o.DoctorName)) return o.DoctorName;
            if (role == UserRole.Dietitian && !string.IsNullOrWhiteSpace(o.DietitianName)) return o.DietitianName;
        }
        var wardId = q.Patient?.WardId ?? q.WardId;
        if (role == UserRole.Nurse && wardId.HasValue && wardNurses.TryGetValue(wardId.Value, out var nurseName) && !string.IsNullOrWhiteSpace(nurseName))
            return nurseName;
        return QueryRules.TeamLabel(role);
    }

    private QueryItemDto ToItem(
        Query q,
        Dictionary<int, (int? Doctor, int? Dietitian, string? DoctorName, string? DietitianName)> owners,
        Dictionary<int, string> wardNurses)
    {
        var last = q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id).LastOrDefault();
        var peer = q.FromRole == _me.Role ? q.ToRole : q.FromRole;
        var ward = q.Patient?.Ward ?? q.Ward;
        var lastRole = last?.SenderRole ?? q.FromRole;
        var awaitingMe = q.Status == QueryStatus.Pending && lastRole != _me.Role;
        var fromPerson = ResolvePersonName(q, q.FromRole, owners, wardNurses);
        var toPerson = ResolvePersonName(q, q.ToRole, owners, wardNurses);
        return new(
            q.Id, $"Q-{q.Id:000}", q.PatientId, q.Patient?.Uhid ?? "", q.Patient?.Name ?? (ward != null ? $"{ward.Name} (ward query)" : "General query"),
            q.Patient?.IpNo ?? "", ward?.Department.Name ?? "", ward?.Name ?? "",
            last?.Text ?? q.Text, last?.Sender.FullName ?? q.CreatedBy.FullName, q.FromRole.ToString(), q.ToRole.ToString(), peer.ToString(),
            fromPerson, toPerson,
            q.Status.ToString(), awaitingMe, q.LastActivityAt, q.Messages.Count,
            q.ResolvedBy?.FullName, q.ResolvedAtUtc, q.Subject, q.Status == QueryStatus.Pending && q.FromRole == _me.Role);
    }

    /// <summary>Every thread of the current user. Pending threads first (awaiting me first), resolved ones below.</summary>
    public async Task<List<QueryItemDto>> ListAsync(CancellationToken ct)
    {
        var list = await QueryRules.InboxAsync(_db, _me, false, ct);
        var owners = await QueryRules.OwnersAsync(_db, list.Where(x => x.PatientId != null).Select(x => x.PatientId!.Value), ct);
        var wardIds = list.Select(x => x.Patient?.WardId ?? x.WardId).Where(x => x.HasValue).Select(x => x!.Value);
        var wardNurses = await QueryRules.WardNursesAsync(_db, wardIds, ct);
        return list
            .OrderBy(x => x.Status == QueryStatus.Resolved ? 1 : 0)
            .ThenBy(x => x.Status == QueryStatus.Pending && QueryRules.LastSenderRole(x) != _me.Role ? 0 : 1)
            .ThenByDescending(x => x.LastActivityAt)
            .Select(q => ToItem(q, owners, wardNurses))
            .ToList();
    }

    private async Task<Query> LoadAsync(int id, CancellationToken ct)
    {
        var q = await QueryRules.WithAll(_db).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException("Query not found.", 404);
        var wards = await Scope.WardIdsAsync(_db, _me, ct) ?? new List<int>();
        var owners = await QueryRules.OwnersAsync(_db, q.PatientId == null ? Array.Empty<int>() : new[] { q.PatientId.Value }, ct);
        if (!QueryRules.Visible(q, _me, wards, owners)) throw new AppException("You cannot access this query.", 403);
        return q;
    }

    private async Task<QueryDetailDto> ToDetailAsync(Query q, CancellationToken ct)
    {
        var owners = await QueryRules.OwnersAsync(_db, q.PatientId == null ? Array.Empty<int>() : new[] { q.PatientId.Value }, ct);
        var wid = q.Patient?.WardId ?? q.WardId;
        var wardNurses = await QueryRules.WardNursesAsync(_db, wid.HasValue ? new[] { wid.Value } : Array.Empty<int>(), ct);
        return new(ToItem(q, owners, wardNurses),
            q.Messages.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id)
                .Select(m => new QueryMessageDto(m.Id, m.Sender.FullName, m.SenderRole.ToString(), m.Text, m.CreatedAt, m.SenderId == _me.Id)).ToList());
    }

    public async Task<QueryDetailDto> GetAsync(int id, CancellationToken ct) => await ToDetailAsync(await LoadAsync(id, ct), ct);

    public async Task<QueryDetailDto> CreateAsync(CreateQueryRequest req, CancellationToken ct)
    {
        var text = req.Text?.Trim() ?? "";
        if (text.Length == 0) throw new AppException("Type your query first.");
        var subject = req.Subject?.Trim() ?? "";
        if (subject.Length == 0) throw new AppException("Enter a subject for the query.");
        if (subject.Length > 100) throw new AppException("The subject can be at most 100 characters.");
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

        var q = await QueryThreads.RaiseAsync(_db, _me.Id, _me.Role, req.ToRole, patientId, wardId, text, ct, subject);
        await _audit.LogAsync("QueryRaised", $"To {req.ToRole}: {text}", patientId, ct: ct);
        await _db.SaveChangesAsync(ct);
        return await ToDetailAsync(await LoadAsync(q.Id, ct), ct);
    }

    public async Task<QueryDetailDto> ReplyAsync(int id, ReplyRequest req, CancellationToken ct)
    {
        var text = req.Text?.Trim() ?? "";
        if (text.Length == 0) throw new AppException("Type your response first.");
        var q = await LoadAsync(id, ct);
        if (q.Status == QueryStatus.Resolved) throw new AppException("This query has already been resolved.");
        QueryThreads.Reply(q, _me.Id, _me.Role, text);
        await _audit.LogAsync("QueryReplied", $"Query #{q.Id}: {text}", q.PatientId, q.Patient?.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
        return await ToDetailAsync(await LoadAsync(id, ct), ct);
    }

    public async Task<QueryDetailDto> ResolveAsync(int id, CancellationToken ct)
    {
        var q = await LoadAsync(id, ct);
        if (q.FromRole != _me.Role)
            throw new AppException("Only the person who raised the query can mark it as resolved.", 403);
        if (q.Status != QueryStatus.Resolved)
        {
            q.Status = QueryStatus.Resolved;
            q.ResolvedById = _me.Id;
            q.ResolvedAtUtc = DateTime.UtcNow;
            await _audit.LogAsync("QueryResolved", $"Query #{q.Id}", q.PatientId, q.Patient?.Uhid, ct: ct);
            await _db.SaveChangesAsync(ct);
        }
        return await ToDetailAsync(await LoadAsync(id, ct), ct);
    }
}
