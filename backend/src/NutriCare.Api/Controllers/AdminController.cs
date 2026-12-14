using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NutriCare.Application.Admin;
using NutriCare.Application.LabTests;
using NutriCare.Domain.Enums;

namespace NutriCare.Api.Controllers;

[ApiController, Authorize(Roles = nameof(UserRole.Admin))]
[Route("api/admin")]
public class AdminController : ControllerBase
{
    private readonly IAdminService _svc;
    private readonly ILabTestService _labs;
    public AdminController(IAdminService svc, ILabTestService labs) { _svc = svc; _labs = labs; }

    [HttpGet("dashboard")]
    public async Task<AdminDashboardDto> Dashboard(CancellationToken ct) => await _svc.GetDashboardAsync(ct);

    [HttpGet("users")]
    public async Task<List<AdminUserDto>> Users([FromQuery] UserRole? role, [FromQuery] string? search, CancellationToken ct) =>
        await _svc.ListUsersAsync(role, search, ct);

    [HttpPost("users")]
    public async Task<AdminUserDto> CreateUser(SaveAdminUserRequest req, CancellationToken ct) =>
        await _svc.CreateUserAsync(req, ct);

    [HttpPut("users/{id:int}")]
    public async Task<AdminUserDto> UpdateUser(int id, SaveAdminUserRequest req, CancellationToken ct) =>
        await _svc.UpdateUserAsync(id, req, ct);

    [HttpGet("departments")]
    public async Task<List<DepartmentDto>> Departments(CancellationToken ct) => await _svc.ListDepartmentsAsync(ct);

    [HttpPost("departments")]
    public async Task<DepartmentDto> CreateDepartment(SaveDepartmentRequest req, CancellationToken ct) => await _svc.CreateDepartmentAsync(req, ct);

    [HttpGet("wards")]
    public async Task<List<AdminWardDto>> Wards(CancellationToken ct) => await _svc.ListWardsAsync(ct);

    [HttpPost("wards")]
    public async Task<AdminWardDto> CreateWard(SaveWardRequest req, CancellationToken ct) => await _svc.CreateWardAsync(req, ct);

    [HttpPut("wards/{id:int}")]
    public async Task<AdminWardDto> UpdateWard(int id, SaveWardRequest req, CancellationToken ct) => await _svc.UpdateWardAsync(id, req, ct);

    [HttpGet("wards/{wardId:int}/beds")]
    public async Task<List<AdminBedDto>> Beds(int wardId, CancellationToken ct) => await _svc.ListBedsAsync(wardId, ct);

    [HttpPost("wards/{wardId:int}/beds")]
    public async Task<AdminBedDto> CreateBed(int wardId, SaveBedRequest req, CancellationToken ct) => await _svc.CreateBedAsync(wardId, req, ct);

    [HttpPut("beds/{bedId:int}")]
    public async Task<AdminBedDto> UpdateBed(int bedId, SaveBedRequest req, CancellationToken ct) => await _svc.UpdateBedAsync(bedId, req, ct);

    [HttpGet("foods/meta")]
    public async Task<AdminFoodMetaDto> FoodMeta(CancellationToken ct) => await _svc.GetFoodMetaAsync(ct);

    [HttpGet("foods")]
    public async Task<PagedResult<AdminFoodDto>> Foods([FromQuery] string? search, [FromQuery] string? dietType, [FromQuery] string? costCategory,
        [FromQuery] bool? active, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        await _svc.ListFoodsAsync(search, dietType, costCategory, active, page, pageSize, ct);

    [HttpPost("foods")]
    public async Task<AdminFoodDto> CreateFood(SaveAdminFoodRequest req, CancellationToken ct) => await _svc.CreateFoodAsync(req, ct);

    [HttpPost("foods/batch")]
    public async Task<List<AdminFoodDto>> CreateFoodsBatch(CreateFoodsBatchRequest req, CancellationToken ct) => await _svc.CreateFoodsBatchAsync(req, ct);

    [HttpPut("foods/{id:int}")]
    public async Task<AdminFoodDto> UpdateFood(int id, SaveAdminFoodRequest req, CancellationToken ct) => await _svc.UpdateFoodAsync(id, req, ct);

    [HttpGet("work-logs")]
    public async Task<PagedResult<AuditLogDto>> WorkLogs([FromQuery] string? search, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        await _svc.ListWorkLogsAsync(search, from, to, page, pageSize, ct);

    [HttpGet("reports")]
    public async Task<PagedResult<AdminReportRowDto>> Reports([FromQuery] string? search, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        await _svc.ListReportsAsync(search, from, to, page, pageSize, ct);

    [HttpGet("reports/{patientId:int}")]
    public async Task<AdminPatientReportDto> ReportDetail(int patientId, CancellationToken ct) =>
        await _svc.GetReportDetailAsync(patientId, ct);

    [HttpGet("lab-reports/{fileId:int}/download")]
    public async Task<IActionResult> DownloadLabReport(int fileId, CancellationToken ct)
    {
        var f = await _labs.DownloadReportAsync(fileId, ct);
        return File(f.Content, f.ContentType, f.FileName);
    }
}
