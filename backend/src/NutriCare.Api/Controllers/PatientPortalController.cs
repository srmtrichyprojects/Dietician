using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NutriCare.Application.Patients;

namespace NutriCare.Api.Controllers;

[ApiController, Authorize(Policy = "PatientOnly")]
[Route("api/patient")]
public class PatientPortalController : ControllerBase
{
    private readonly IPatientPortalService _svc;
    public PatientPortalController(IPatientPortalService svc) { _svc = svc; }

    [HttpGet("me")]
    public async Task<PatientMeDto> Me(CancellationToken ct) => await _svc.GetMeAsync(ct);

    [HttpGet("today")]
    public async Task<PatientTodayDietDto> Today(CancellationToken ct) => await _svc.GetTodayDietAsync(ct);

    [HttpGet("plan")]
    public async Task<PatientDietPlanDto> Plan(CancellationToken ct) => await _svc.GetDietPlanAsync(ct);

    [HttpGet("lab-tests")]
    public async Task<List<PatientLabTestDto>> LabTests(CancellationToken ct) => await _svc.GetLabTestsAsync(ct);

    [HttpGet("lab-reports/{fileId:int}/download")]
    public async Task<IActionResult> DownloadLabReport(int fileId, CancellationToken ct)
    {
        var f = await _svc.DownloadLabReportAsync(fileId, ct);
        return File(f.Content, f.ContentType, f.FileName);
    }
}
