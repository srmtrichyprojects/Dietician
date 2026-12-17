using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NutriCare.Application.History;
using NutriCare.Application.LabTests;
using NutriCare.Application.Lookups;
using NutriCare.Application.Notifications;
using NutriCare.Application.Patients;
using NutriCare.Application.Queries;
using NutriCare.Application.Sensory;
using NutriCare.Domain.Enums;

namespace NutriCare.Api.Controllers;

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin))]
[Route("api/patients")]
public class PatientsController : ControllerBase
{
    private readonly IPatientService _svc;
    public PatientsController(IPatientService svc) { _svc = svc; }

    [HttpGet] public async Task<List<PatientListItemDto>> List(CancellationToken ct) => await _svc.ListAsync(ct);
    [HttpGet("refs")] public async Task<List<PatientRefDto>> Refs(CancellationToken ct) => await _svc.RefsAsync(ct);
    [HttpGet("{id:int}")] public async Task<PatientListItemDto> Get(int id, CancellationToken ct) => await _svc.GetAsync(id, ct);
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor))]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IPatientService _svc;
    public OrdersController(IPatientService svc) { _svc = svc; }

    /// <summary>Doctor places (or replaces) the diet order of a patient.</summary>
    [HttpPost] public async Task<FoodStatusDto> Place(PlaceOrderRequest req, CancellationToken ct) => await _svc.PlaceOrderAsync(req, ct);

    [HttpPut("{orderId:int}")] public async Task<FoodStatusDto> Update(int orderId, PlaceOrderRequest req, CancellationToken ct) => await _svc.UpdateOrderAsync(orderId, req, ct);
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin))]
[Route("api/lookups")]
public class LookupsController : ControllerBase
{
    private readonly ILookupService _svc;
    public LookupsController(ILookupService svc) { _svc = svc; }
    [HttpGet] public async Task<LookupsDto> Get(CancellationToken ct) => await _svc.GetAsync(ct);
    [HttpGet("foods")] public async Task<List<FoodDto>> Foods([FromQuery] string? dietType, [FromQuery] string? costCategory, CancellationToken ct) =>
        await _svc.FoodsAsync(dietType, costCategory, ct);
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin))]
[Route("api/queries")]
public class QueriesController : ControllerBase
{
    private readonly IQueryService _svc;
    public QueriesController(IQueryService svc) { _svc = svc; }

    /// <param name="box">inbox (sent to my role) or sent (raised by me)</param>
    [HttpGet] public async Task<List<QueryItemDto>> List(CancellationToken ct = default) => await _svc.ListAsync(ct);
    [HttpGet("{id:int}")] public async Task<QueryDetailDto> Get(int id, CancellationToken ct) => await _svc.GetAsync(id, ct);
    [HttpPost] public async Task<QueryDetailDto> Create(CreateQueryRequest req, CancellationToken ct) => await _svc.CreateAsync(req, ct);
    [HttpPost("{id:int}/reply")] public async Task<QueryDetailDto> Reply(int id, ReplyRequest req, CancellationToken ct) => await _svc.ReplyAsync(id, req, ct);
    [HttpPost("{id:int}/resolve")] public async Task<QueryDetailDto> Resolve(int id, CancellationToken ct) => await _svc.ResolveAsync(id, ct);
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Admin))]
[Route("api/history")]
public class HistoryController : ControllerBase
{
    private readonly IHistoryService _svc;
    public HistoryController(IHistoryService svc) { _svc = svc; }

    [HttpGet]
    public async Task<List<HistoryRowDto>> List([FromQuery] string? search, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct)
        => await _svc.ListAsync(search, from, to, ct);

    [HttpGet("{orderId:int}")] public async Task<PatientRecordDto> Record(int orderId, CancellationToken ct) => await _svc.RecordAsync(orderId, ct);

    /// <summary>The whole (filtered) history table as Excel; each patient name links to that patient's own sheet.</summary>
    [HttpGet("export.xlsx")]
    public async Task<IActionResult> Export([FromQuery] string? search, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct)
    {
        var rows = await _svc.ListAsync(search, from, to, ct);
        var records = new List<PatientRecordDto>();
        foreach (var r in rows) records.Add(await _svc.RecordAsync(r.OrderId, ct));
        return File(NutriCare.Api.HistoryExport.Workbook(rows, records),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"History_{DateTime.UtcNow.AddHours(5.5):yyyyMMdd}.xlsx");
    }

    /// <summary>One patient's record (details + history rows) as PDF.</summary>
    [HttpGet("{orderId:int}/record.pdf")]
    public async Task<IActionResult> RecordPdf(int orderId, CancellationToken ct)
    {
        var rec = await _svc.RecordAsync(orderId, ct);
        return File(NutriCare.Api.HistoryExport.RecordPdf(rec), "application/pdf", $"{rec.Uhid}_record.pdf");
    }
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin))]
[Route("api/notifications")]
public class NotificationsController : ControllerBase
{
    private readonly INotificationService _svc;
    public NotificationsController(INotificationService svc) { _svc = svc; }

    /// <summary>Polled by the UI every ~15 seconds.</summary>
    [HttpGet] public async Task<NotificationFeedDto> Feed(CancellationToken ct) => await _svc.FeedAsync(ct);
    [HttpPost("{id:int}/read")] public async Task<IActionResult> Read(int id, CancellationToken ct) { await _svc.MarkReadAsync(id, ct); return NoContent(); }
    [HttpPost("read-all")] public async Task<IActionResult> ReadAll(CancellationToken ct) { await _svc.MarkAllReadAsync(ct); return NoContent(); }
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Admin))]
[Route("api/lab-tests")]
public class LabTestsController : ControllerBase
{
    private readonly ILabTestService _svc;
    public LabTestsController(ILabTestService svc) { _svc = svc; }

    [HttpGet("patient/{patientId:int}"), Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian))]
    public async Task<List<LabTestDto>> ListForPatient(int patientId, CancellationToken ct) =>
        await _svc.ListForPatientAsync(patientId, ct);

    [HttpPost("patient/{patientId:int}"), Authorize(Roles = nameof(UserRole.Doctor))]
    public async Task<List<LabTestDto>> CreateForPatient(int patientId, CreateLabTestsRequest req, CancellationToken ct) =>
        await _svc.CreateForPatientAsync(patientId, req, ct);

    [HttpGet("ward"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<List<LabTestDto>> ListForWard(CancellationToken ct) =>
        await _svc.ListForWardAsync(ct);

    [HttpPost("{labTestId:int}/reports"), Authorize(Roles = nameof(UserRole.Nurse))]
    [RequestSizeLimit(105 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 105 * 1024 * 1024)]
    public async Task<LabTestDto> UploadReports(int labTestId, [FromForm] List<IFormFile> files, CancellationToken ct)
    {
        var items = new List<ReportUploadInput>();
        foreach (var f in files ?? new List<IFormFile>())
        {
            using var ms = new MemoryStream();
            await f.CopyToAsync(ms, ct);
            items.Add(new ReportUploadInput(f.FileName, f.ContentType ?? "", f.Length, ms.ToArray()));
        }
        return await _svc.UploadReportsAsync(labTestId, items, ct);
    }

    [HttpGet("patient/{patientId:int}/files.zip"), Authorize(Roles = nameof(UserRole.Nurse) + "," + nameof(UserRole.Dietitian))]
    public async Task<IActionResult> DownloadAllZip(int patientId, CancellationToken ct)
    {
        var f = await _svc.DownloadAllReportsZipAsync(patientId, ct);
        return File(f.Content, f.ContentType, f.FileName);
    }

    /// <summary>The dietitian opened the lab records of a patient: clears the red "New" badge.</summary>
    [HttpPost("patient/{patientId:int}/seen"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> MarkSeen(int patientId, CancellationToken ct) { await _svc.MarkSeenAsync(patientId, ct); return NoContent(); }

    [HttpGet("reports/{fileId:int}/download"), Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Dietitian))]
    public async Task<IActionResult> DownloadReport(int fileId, CancellationToken ct)
    {
        var f = await _svc.DownloadReportAsync(fileId, ct);
        return File(f.Content, f.ContentType, f.FileName);
    }
}

[ApiController, Authorize(Roles = nameof(UserRole.Doctor))]
[Route("api/doctor/patients/{id:int}/lab-reports")]
public class DoctorLabReportsController : ControllerBase
{
    private readonly ILabTestService _svc;
    public DoctorLabReportsController(ILabTestService svc) { _svc = svc; }

    [HttpGet("files.zip")]
    public async Task<IActionResult> DownloadAllZip(int id, CancellationToken ct)
    {
        var f = await _svc.DownloadAllReportsZipAsync(id, ct);
        return File(f.Content, f.ContentType, f.FileName);
    }
}

[ApiController, Authorize(Roles = nameof(UserRole.Dietitian) + "," + nameof(UserRole.Kitchen))]
[Route("api/sensory")]
public class SensoryController : ControllerBase
{
    private readonly ISensoryService _svc;
    public SensoryController(ISensoryService svc) { _svc = svc; }

    [HttpGet] public async Task<SensoryDayDto> Get([FromQuery] DateOnly? date, CancellationToken ct) => await _svc.GetAsync(date, ct);

    [HttpPost("observations"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> Save(SaveSensoryRequest req, CancellationToken ct) { await _svc.SaveAsync(req, ct); return NoContent(); }

    [HttpPost("approve"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> Approve(ApproveSensoryRequest req, CancellationToken ct) { await _svc.ApproveAsync(req, ct); return NoContent(); }
}
