using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NutriCare.Application.Workflow;
using NutriCare.Domain.Enums;

namespace NutriCare.Api.Controllers;

/// <summary>Dietitian -> Nurse -> Kitchen -> Transport -> Nurse steps of the diet workflow.</summary>
[ApiController, Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse) + "," + nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport) + "," + nameof(UserRole.Admin))]
[Route("api/workflow")]
public class WorkflowController : ControllerBase
{
    private readonly IWorkflowService _svc;
    public WorkflowController(IWorkflowService svc) { _svc = svc; }

    public record MealIds(List<int> Ids);

    // Chart of one order (assessment + menu plan): Dietitian edits it, Nurse previews it
    [HttpGet("orders/{id:int}/chart"), Authorize(Roles = nameof(UserRole.Dietitian) + "," + nameof(UserRole.Nurse))]
    public async Task<ChartDto> Chart(int id, CancellationToken ct) => await _svc.ChartAsync(id, ct);

    // Dietitian
    [HttpPost("plan"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> SavePlan(SavePlanRequest req, CancellationToken ct) { await _svc.SavePlanAsync(req, ct); return NoContent(); }

    [HttpPost("orders/{id:int}/planning-mode"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> SetPlanningMode(int id, SetPlanningModeRequest req, CancellationToken ct) { await _svc.SetPlanningModeAsync(id, req.PlanningMode, ct); return NoContent(); }

    [HttpPost("orders/{id:int}/day"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> SaveDay(int id, SaveDayRequest req, CancellationToken ct) { await _svc.SaveDayAsync(id, req, ct); return NoContent(); }

    [HttpPost("orders/{id:int}/revise"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> Revise(int id, RevisePlanRequest req, CancellationToken ct) { await _svc.RevisePlanAsync(id, req, ct); return NoContent(); }

    [HttpPost("orders/{id:int}/freeze"), Authorize(Roles = nameof(UserRole.Dietitian))]
    public async Task<IActionResult> Freeze(int id, CancellationToken ct) { await _svc.FreezeAsync(id, ct); return NoContent(); }

    // Nurse
    [HttpPost("confirm"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<IActionResult> Confirm(ConfirmRequest req, CancellationToken ct) { await _svc.ConfirmAsync(req, ct); return NoContent(); }

    [HttpPost("orders/{id:int}/acknowledge-npo"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<IActionResult> AckNpo(int id, CancellationToken ct) { await _svc.AcknowledgeNpoAsync(id, ct); return NoContent(); }

    [HttpPost("meals/{id:int}/receive"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<IActionResult> Receive(int id, CancellationToken ct) { await _svc.ReceiveAsync(id, ct); return NoContent(); }

    [HttpPost("consumption"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<IActionResult> Consumption(ConsumptionRequest req, CancellationToken ct) { await _svc.ReportConsumptionAsync(req, ct); return NoContent(); }

    [HttpGet("feedback"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<List<MealFeedbackDto>> ListFeedback(CancellationToken ct) => await _svc.ListFeedbackAsync(ct);

    [HttpPost("feedback"), Authorize(Roles = nameof(UserRole.Nurse))]
    public async Task<MealFeedbackDto> SubmitFeedback(CreateMealFeedbackRequest req, CancellationToken ct) => await _svc.SubmitFeedbackAsync(req, ct);

    [HttpGet("patients/{patientId:int}/feedback"), Authorize(Roles = nameof(UserRole.Doctor) + "," + nameof(UserRole.Dietitian))]
    public async Task<List<MealFeedbackDto>> PatientFeedback(int patientId, CancellationToken ct) => await _svc.PatientFeedbackAsync(patientId, ct);

    [HttpGet("kitchen/feedback"), Authorize(Roles = nameof(UserRole.Kitchen))]
    public async Task<List<KitchenFeedbackDto>> KitchenFeedback(CancellationToken ct) => await _svc.KitchenFeedbackAsync(ct);

    // Boards (today's meals) for nurse / kitchen / transport / dietitian
    [HttpGet("meals")]
    public async Task<List<MealRowDto>> Meals([FromQuery] string? stage, CancellationToken ct) => await _svc.MealsAsync(stage, ct);

    // Kitchen / Transport reads
    [HttpGet("production"), Authorize(Roles = nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport))]
    public async Task<List<ProductionLineDto>> Production(CancellationToken ct) => await _svc.ProductionAsync(ct);

    [HttpGet("batches"), Authorize(Roles = nameof(UserRole.Kitchen) + "," + nameof(UserRole.Transport))]
    public async Task<List<BatchDto>> Batches([FromQuery] string kind, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) => await _svc.BatchesAsync(kind, from, to, ct);

    [HttpGet("kitchen-history"), Authorize(Roles = nameof(UserRole.Kitchen))]
    public async Task<List<KitchenHistoryRowDto>> KitchenHistory([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) => await _svc.KitchenHistoryAsync(from, to, ct);

    // Kitchen
    [HttpPost("meals/prepare"), Authorize(Roles = nameof(UserRole.Kitchen))]
    public async Task<IActionResult> Prepare(MealIds req, CancellationToken ct) { await _svc.PrepareAsync(req.Ids, ct); return NoContent(); }

    [HttpPost("dispatch"), Authorize(Roles = nameof(UserRole.Kitchen))]
    public async Task<IActionResult> Dispatch(DispatchRequest req, CancellationToken ct) => Ok(new { dispatchReportId = await _svc.DispatchAsync(req, ct) });

    // Transport
    [HttpPost("dispatch/acknowledge"), Authorize(Roles = nameof(UserRole.Transport))]
    public async Task<IActionResult> AcknowledgeDispatch(AcknowledgeDispatchRequest req, CancellationToken ct) { await _svc.AcknowledgeDispatchAsync(req, ct); return NoContent(); }

    [HttpPost("deliver"), Authorize(Roles = nameof(UserRole.Transport))]
    public async Task<IActionResult> Deliver(DeliverRequest req, CancellationToken ct) { await _svc.DeliverAsync(req, ct); return NoContent(); }
}
