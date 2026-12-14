using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.LabTests;

public record LabTestReportFileDto(int Id, string FileName, string ContentType, long SizeBytes, DateTime UploadedAtUtc);

public record LabTestDto(
    int Id, int PatientId, string PatientName, string Uhid, string IpNo,
    string TestName, string? Instruction, LabTestPriority Priority,
    int SortOrder, LabTestStatus Status, string RequestedByDoctorName, DateTime RequestedAtUtc,
    DateTime? ReportedAtUtc, List<LabTestReportFileDto> ReportFiles);

public record CreateLabTestItem(string TestName, string? Instruction, LabTestPriority Priority, int SortOrder);
public record CreateLabTestsRequest(List<CreateLabTestItem> Tests);
public record ReportUploadInput(string FileName, string ContentType, long SizeBytes, byte[] Content);
public record ReportFileDownload(string FileName, string ContentType, byte[] Content);

public interface ILabTestService
{
    Task<List<LabTestDto>> ListForPatientAsync(int patientId, CancellationToken ct);
    Task<List<LabTestDto>> CreateForPatientAsync(int patientId, CreateLabTestsRequest req, CancellationToken ct);
    Task<List<LabTestDto>> ListForWardAsync(CancellationToken ct);
    Task<LabTestDto> UploadReportsAsync(int labTestId, List<ReportUploadInput> files, CancellationToken ct);
    Task<ReportFileDownload> DownloadReportAsync(int fileId, CancellationToken ct);
}

public class LabTestService : ILabTestService
{
    private const long MaxReportBytes = 10 * 1024 * 1024;
    private static readonly HashSet<string> AllowedExt = new(StringComparer.OrdinalIgnoreCase) { ".pdf", ".jpg", ".jpeg", ".png" };
    private static readonly Dictionary<string, string> DefaultContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png"
    };

    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    private readonly IAuditLogger _audit;

    public LabTestService(IAppDbContext db, ICurrentUser me, IAuditLogger audit) { _db = db; _me = me; _audit = audit; }

    private async Task<Patient> EnsurePatientInScopeAsync(int patientId, CancellationToken ct)
    {
        var patient = await _db.Patients.FirstOrDefaultAsync(p => p.Id == patientId && p.IsAdmitted, ct)
                      ?? throw new AppException("Patient not found.", 404);
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(patient.WardId))
            throw new AppException("This patient is not in your wards.", 403);
        return patient;
    }

    private static LabTestDto ToDto(LabTest t) => new(
        t.Id, t.PatientId, t.Patient?.Name ?? "", t.Patient?.Uhid ?? "", t.Patient?.IpNo ?? "",
        t.TestName, t.Instruction, t.Priority, t.SortOrder, t.Status,
        t.RequestedByDoctor?.FullName ?? "", t.RequestedAtUtc, t.ReportedAtUtc,
        t.ReportFiles.OrderBy(f => f.Id).Select(f => new LabTestReportFileDto(f.Id, f.FileName, f.ContentType, f.SizeBytes, f.UploadedAtUtc)).ToList());

    public async Task<List<LabTestDto>> ListForPatientAsync(int patientId, CancellationToken ct)
    {
        await EnsurePatientInScopeAsync(patientId, ct);
        var rows = await _db.LabTests
            .Include(x => x.Patient)
            .Include(x => x.RequestedByDoctor)
            .Include(x => x.ReportFiles)
            .Where(x => x.PatientId == patientId)
            .OrderByDescending(x => x.Priority)
            .ThenBy(x => x.SortOrder)
            .ThenBy(x => x.RequestedAtUtc)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    public async Task<List<LabTestDto>> CreateForPatientAsync(int patientId, CreateLabTestsRequest req, CancellationToken ct)
    {
        var patient = await EnsurePatientInScopeAsync(patientId, ct);
        if (req.Tests == null || req.Tests.Count == 0)
            throw new AppException("Add at least one lab test.");

        var now = DateTime.UtcNow;
        foreach (var item in req.Tests)
        {
            var name = (item.TestName ?? "").Trim();
            if (name.Length == 0) throw new AppException("Every lab test needs a test name.");
            if (item.SortOrder <= 0) throw new AppException("Order must be a positive number.");
            var priority = Enum.IsDefined(typeof(LabTestPriority), item.Priority) ? item.Priority : LabTestPriority.Normal;
            var instr = string.IsNullOrWhiteSpace(item.Instruction) ? null : item.Instruction.Trim();

            _db.LabTests.Add(new LabTest
            {
                PatientId = patientId,
                TestName = name,
                Instruction = instr,
                Priority = priority,
                SortOrder = item.SortOrder,
                Status = LabTestStatus.Pending,
                RequestedByDoctorId = _me.Id,
                RequestedAtUtc = now
            });
        }

        Notify.ToRole(_db, UserRole.Nurse, "New lab test requested",
            $"New lab test requested for {patient.Name} ({patient.Uhid})", "lab", patientId, patient.WardId);
        await _audit.LogAsync("LabTestsRequested", $"{patient.Uhid}: {req.Tests.Count} lab test(s) requested", patientId, patient.Uhid, ct: ct);

        await _db.SaveChangesAsync(ct);
        return await ListForPatientAsync(patientId, ct);
    }

    public async Task<List<LabTestDto>> ListForWardAsync(CancellationToken ct)
    {
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        var ids = wards ?? new List<int>();
        var rows = await _db.LabTests
            .Include(x => x.Patient)
            .Include(x => x.RequestedByDoctor)
            .Include(x => x.ReportFiles)
            .Where(x => x.Patient.IsAdmitted && (wards == null || ids.Contains(x.Patient.WardId)))
            .OrderByDescending(x => x.Priority)
            .ThenBy(x => x.SortOrder)
            .ThenBy(x => x.RequestedAtUtc)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    public async Task<LabTestDto> UploadReportsAsync(int labTestId, List<ReportUploadInput> files, CancellationToken ct)
    {
        if (files == null || files.Count == 0)
            throw new AppException("Select at least one report file to upload.");

        var test = await _db.LabTests
            .Include(x => x.Patient)
            .Include(x => x.RequestedByDoctor)
            .Include(x => x.ReportFiles)
            .FirstOrDefaultAsync(x => x.Id == labTestId, ct)
            ?? throw new AppException("Lab test not found.", 404);

        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(test.Patient.WardId))
            throw new AppException("This patient is not in your ward.", 403);

        var now = DateTime.UtcNow;
        foreach (var f in files)
        {
            var fileName = Path.GetFileName((f.FileName ?? "").Trim());
            var ext = Path.GetExtension(fileName);
            if (string.IsNullOrWhiteSpace(fileName) || !AllowedExt.Contains(ext))
                throw new AppException($"Invalid file type for '{fileName}'. Only PDF, JPG, and PNG files are allowed.");
            if (f.SizeBytes <= 0 || f.Content == null || f.Content.Length == 0)
                throw new AppException($"File '{fileName}' is empty.");
            if (f.SizeBytes > MaxReportBytes || f.Content.Length > MaxReportBytes)
                throw new AppException($"File '{fileName}' exceeds the 10 MB limit.");

            var contentType = string.IsNullOrWhiteSpace(f.ContentType) || !DefaultContentTypes.ContainsValue(f.ContentType)
                ? DefaultContentTypes[ext]
                : f.ContentType;

            test.ReportFiles.Add(new LabTestReportFile
            {
                LabTestId = test.Id,
                FileName = fileName,
                ContentType = contentType,
                SizeBytes = f.SizeBytes,
                Content = f.Content,
                UploadedAtUtc = now,
                UploadedByUserId = _me.Id
            });
        }

        if (test.Status == LabTestStatus.Pending)
        {
            test.Status = LabTestStatus.Reported;
            test.ReportedAtUtc = now;
            test.ReportedByUserId = _me.Id;
        }

        Notify.ToUser(_db, test.RequestedByDoctorId, "Lab report attached",
            $"Lab report attached for {test.TestName} – {test.Patient.Name} ({test.Patient.Uhid})", "lab", test.PatientId);

        var activeOrder = await _db.DietOrders.AsNoTracking()
            .Where(o => o.PatientId == test.PatientId && o.IsActive)
            .Select(o => new { o.Id, o.AssignedDietitianId })
            .FirstOrDefaultAsync(ct);
        var dietMsg = $"Lab report attached for {test.TestName} – {test.Patient.Name} ({test.Patient.Uhid}). Review the diet plan.";
        if (activeOrder?.AssignedDietitianId != null)
            Notify.ToUser(_db, activeOrder.AssignedDietitianId.Value, "Lab report attached", dietMsg, "lab", test.PatientId);
        else
            Notify.ToRole(_db, UserRole.Dietitian, "Lab report attached", dietMsg, "lab", test.PatientId);

        await _audit.LogAsync("LabReportUploaded", $"{test.Patient.Uhid}: {test.TestName} ({files.Count} file(s))", test.PatientId, test.Patient.Uhid, ct: ct);

        await _db.SaveChangesAsync(ct);
        return ToDto(test);
    }

    public async Task<ReportFileDownload> DownloadReportAsync(int fileId, CancellationToken ct)
    {
        var file = await _db.LabTestReportFiles
            .Include(f => f.LabTest).ThenInclude(t => t.Patient)
            .FirstOrDefaultAsync(f => f.Id == fileId, ct)
            ?? throw new AppException("Report file not found.", 404);

        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(file.LabTest.Patient.WardId))
            throw new AppException("You cannot access this report.", 403);

        return await ReadReportFileAsync(file, ct);
    }

    public static async Task<ReportFileDownload> ReadReportFileAsync(LabTestReportFile file, CancellationToken ct)
    {
        if (file.SizeBytes > MaxReportBytes)
            throw new AppException("Report file exceeds maximum size of 10 MB.", 400);

        byte[]? bytes = file.Content;
        if (bytes == null && !string.IsNullOrWhiteSpace(file.StoragePath) && File.Exists(file.StoragePath))
            bytes = await File.ReadAllBytesAsync(file.StoragePath, ct);

        if (bytes == null || bytes.Length == 0)
            throw new AppException("Report file content not found.", 404);

        return new ReportFileDownload(file.FileName, file.ContentType, bytes);
    }
}
