using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Application.Queries;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;

namespace NutriCare.Application.Workflow;

public record PlanItemInput(MealSlot Slot, int? FoodItemId, string FoodName, decimal Quantity, string Unit, int Calories, string? Instruction, int DayNumber = 1);
/// <summary>SendToNurse=false saves a draft only (Oral / NPO stay Pending). Parenteral / Enteral have no nurse step: saving prescribes the chart.</summary>
public record SavePlanRequest(int OrderId, List<PlanItemInput> Items, string? AssessmentJson, bool SendToNurse = true, PlanningMode? PlanningMode = null);
public record SetPlanningModeRequest(PlanningMode PlanningMode);
/// <summary>Send=false saves the day as a draft (Full course only, nothing reaches the nurse / kitchen); Send=true sends that day.</summary>
public record SaveDayRequest(int DayNumber, List<PlanItemInput> Items, bool Send = true);
public record RevisePlanRequest(List<PlanItemInput> Items, string? AssessmentJson = null);
public record ConfirmRequest(int OrderId, bool Accept, string? Reason = null);
public record ConsumptionRequest(int MealId, ConsumptionResponse Response, string? Reason);
public record CreateMealFeedbackRequest(int MealId, string Rating, string? Comment);
public record MealFeedbackDto(int Id, int PatientId, int OrderId, int DayNumber, string MealSlot, string Rating, string? Comment, int SubmittedByNurseId, string SubmittedByNurseName, DateTime SubmittedAtUtc);
public record DispatchRequest(int WardId, List<int> MealIds);
public record AcknowledgeDispatchRequest(List<int> DispatchReportIds);
public record DeliverRequest(List<int> MealIds);

public record MealRowDto(
    int Id, int OrderId, int PatientId, string Patient, string Uhid, string Ward, string Bed, int Day, string Slot, string Food,
    string FoodIds, string Stage, string? Response, string? Reason, int? DispatchReportId,
    string IpNo, string Condition, DateTime? DeliveredAtUtc, DateTime? ReceivedAtUtc, DateTime? ReportedAtUtc, bool IsRevised);

public record ProductionLineDto(
    int MealId, int OrderId, int PatientId, string Slot, string Ward, int WardId, string Department, string Stage,
    string FoodCode, string FoodName, decimal Quantity, string Unit, string Instruction,
    DateTime? PreparedAtUtc, DateTime? DispatchedAtUtc, DateTime? DeliveredAtUtc, DateTime? ReceivedAtUtc, string? ReceivedBy,
    int? DispatchReportId, bool DispatchAcknowledged, string? AcknowledgedByName, DateTime? AcknowledgedAtUtc, bool IsRevised, bool ItemRevised = false, string Mode = "Oral");

public record KitchenHistoryFoodDto(string FoodCode, string FoodName, decimal Quantity, string Unit, string Instruction);
public record KitchenHistoryRowDto(DateOnly Date, string Slot, DateTime? PreparedAtUtc, DateTime? SensoryApprovedAtUtc, DateTime? SentToTransportAtUtc, DateTime? AcknowledgedAtUtc, string? AcknowledgedByName, List<KitchenHistoryFoodDto> Foods);

public record BatchWardDto(string Department, string Ward, int Patients, DateTime? DeliveredAtUtc, DateTime? ReceivedAtUtc, string? ReceivedBy);
public record BatchDto(DateOnly Date, string Slot, int Patients, DateTime? PreparedAtUtc, DateTime? DispatchedAtUtc, DateTime? AcknowledgedAtUtc, decimal TotalQuantity, List<BatchWardDto> Wards);

public record ChartItemDto(
    int DayNumber, string Slot, int? FoodItemId, string? FoodCode, string FoodName,
    string ItemsSummary, string CostCategory, decimal Price,
    decimal Quantity, string Unit, int Calories, string Instruction, bool IsRevised);

/// <summary>Everything the Dietitian form / Nurse preview needs for one order (assessment is the raw JSON the dietitian saved).</summary>
public record ChartDto(
    int OrderId, int PatientId, string Patient, string Uhid, string IpNo, int Age, string Sex, string Ward, string Bed, string Condition,
    string PatientType, string PlanningMode, int CurrentVersion, string Mode, string ModeLabel, string Summary, string? Division, string? DietName, string? SubType, int Days, DateOnly StartDate,
    string? DoctorName, string? DietitianName, string ClinicalNotes, string Remarks,
    bool ChartPrescribed, string Confirmation, bool Frozen, bool NpoAcknowledged, int? DeclinedQueryId,
    string AssessmentJson, List<ChartItemDto> Items);

public interface IWorkflowService
{
    Task<ChartDto> ChartAsync(int orderId, CancellationToken ct);                  // Dietitian / Nurse: full chart of one order
    Task SavePlanAsync(SavePlanRequest req, CancellationToken ct);                 // Dietitian
    Task SetPlanningModeAsync(int orderId, PlanningMode mode, CancellationToken ct); // Dietitian (before freeze)
    Task SaveDayAsync(int orderId, SaveDayRequest req, CancellationToken ct);      // Dietitian (DayByDay after freeze)
    Task RevisePlanAsync(int orderId, RevisePlanRequest req, CancellationToken ct); // Dietitian (revise frozen undispatched slots)
    Task FreezeAsync(int orderId, CancellationToken ct);                           // Dietitian: freeze + send to kitchen
    Task ConfirmAsync(ConfirmRequest req, CancellationToken ct);                   // Nurse: category confirmation
    Task AcknowledgeNpoAsync(int orderId, CancellationToken ct);                   // Nurse
    Task<List<MealRowDto>> MealsAsync(string? stage, CancellationToken ct);        // Kitchen / Transport / Nurse boards (today's meals)
    Task<List<ProductionLineDto>> ProductionAsync(CancellationToken ct);           // Kitchen / Transport: today's food items per meal
    Task<List<BatchDto>> BatchesAsync(string kind, DateOnly? from, DateOnly? to, CancellationToken ct); // Kitchen / Transport history
    Task<List<KitchenHistoryRowDto>> KitchenHistoryAsync(DateOnly? from, DateOnly? to, CancellationToken ct); // Kitchen history: foods prepared per date + meal session
    Task PrepareAsync(List<int> mealIds, CancellationToken ct);                    // Kitchen
    Task<int> DispatchAsync(DispatchRequest req, CancellationToken ct);            // Kitchen: dispatch report per ward
    Task AcknowledgeDispatchAsync(AcknowledgeDispatchRequest req, CancellationToken ct); // Transport: acknowledge receipt
    Task DeliverAsync(DeliverRequest req, CancellationToken ct);                   // Transport
    Task ReceiveAsync(int mealId, CancellationToken ct);                           // Nurse sign-off
    Task ReportConsumptionAsync(ConsumptionRequest req, CancellationToken ct);     // Nurse
    Task<List<MealFeedbackDto>> ListFeedbackAsync(CancellationToken ct);           // Nurse
    Task<MealFeedbackDto> SubmitFeedbackAsync(CreateMealFeedbackRequest req, CancellationToken ct); // Nurse
    Task<List<MealFeedbackDto>> PatientFeedbackAsync(int patientId, CancellationToken ct);          // Doctor / Dietitian
}

public class WorkflowService : IWorkflowService
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _me;
    private readonly IAuditLogger _audit;
    public WorkflowService(IAppDbContext db, ICurrentUser me, IAuditLogger audit) { _db = db; _me = me; _audit = audit; }

    private async Task<DietOrder> OrderAsync(int id, CancellationToken ct) =>
        await _db.DietOrders.Include(o => o.Patient).Include(o => o.PlanItems).Include(o => o.Meals)
            .FirstOrDefaultAsync(o => o.Id == id && o.IsActive, ct)
        ?? throw new AppException("Diet order not found or no longer active.", 404);

    // ───────── Chart (read) ─────────
    public async Task<ChartDto> ChartAsync(int orderId, CancellationToken ct)
    {
        var o = await _db.DietOrders
            .Include(x => x.Patient).ThenInclude(p => p.Ward)
            .Include(x => x.OrderedByDoctor).Include(x => x.AssignedDietitian)
            .Include(x => x.PlanItems).ThenInclude(i => i.FoodItem)
            .FirstOrDefaultAsync(x => x.Id == orderId, ct)
            ?? throw new AppException("Diet order not found.", 404);
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(o.Patient.WardId)) throw new AppException("This patient is not in your wards.", 403);
        var p = o.Patient;
        var revisedSlots = o.Meals
            .Where(m => m.IsRevised && m.Stage < MealStage.Delivered)
            .Select(m => (m.Day, m.Slot))
            .ToHashSet();
        var items = o.PlanItems.OrderBy(i => i.DayNumber).ThenBy(i => i.Slot).ThenBy(i => i.Id)
            .Select(i => new ChartItemDto(
                i.DayNumber, Labels.Slot(i.Slot), i.FoodItemId,
                !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : i.FoodItem?.Code,
                i.FoodName, i.ItemsSummary, i.CostCategory, i.Price,
                i.Quantity, i.Unit, i.Calories, i.Instruction,
                revisedSlots.Contains((i.DayNumber, i.Slot)))).ToList();
        return new ChartDto(o.Id, p.Id, p.Name, p.Uhid, p.IpNo, p.Age, p.Sex, p.Ward.Name, Labels.Bed(p.Bed), p.Condition,
            Labels.PatientType(o.PatientType), o.PlanningMode.ToString(), o.CurrentVersion, o.Mode.ToString(), Labels.Mode(o.Mode), Labels.Summary(o), o.Division?.ToString(), o.DietName, o.SubType, o.Days, o.StartDate,
            o.OrderedByDoctor?.FullName, o.AssignedDietitian?.FullName, o.ClinicalNotes, o.Remarks,
            o.ChartPrescribed, o.Confirmation.ToString(), o.Frozen, o.NpoAcknowledged, o.DeclinedQueryId,
            o.AssessmentJson, items);
    }

    // ───────── Dietitian ─────────
    private static void ValidateRequiredDays(DietOrder o, ICollection<MealPlanItem> items)
    {
        if (o.Mode == FeedingMode.Npo) return;
        // Both planning modes only send today's day; the other days of a Full course can stay drafts.
        var reqDay = OrderRules.CurrentDayNumber(o, OrderRules.Today()) ?? 1;
        if (!items.Any(i => i.DayNumber == reqDay))
            throw new AppException($"Add at least one meal item for Day {reqDay}.");
    }

    private async Task AddPlanItemsAsync(DietOrder o, List<PlanItemInput> inputs, Dictionary<int, MealPlanItem> oldSnapshots, CancellationToken ct)
    {
        var reqFoodIds = inputs.Where(i => i.FoodItemId.HasValue).Select(i => i.FoodItemId!.Value).Distinct().ToList();
        var foodsById = reqFoodIds.Count == 0
            ? new Dictionary<int, FoodItem>()
            : await _db.FoodItems.AsNoTracking().Include(f => f.Items).Where(f => reqFoodIds.Contains(f.Id)).ToDictionaryAsync(f => f.Id, ct);

        foreach (var i in inputs)
        {
            FoodItem? fi = i.FoodItemId.HasValue && foodsById.TryGetValue(i.FoodItemId.Value, out var found) ? found : null;
            MealPlanItem? prev = i.FoodItemId.HasValue && oldSnapshots.TryGetValue(i.FoodItemId.Value, out var old) ? old : null;

            string code;
            string itemsSummary;
            string costCategory;
            decimal price;
            if (fi != null && !fi.IsActive && prev != null)
            {
                code = !string.IsNullOrEmpty(prev.FoodCode) ? prev.FoodCode : fi.Code;
                itemsSummary = !string.IsNullOrEmpty(prev.ItemsSummary) ? prev.ItemsSummary : Labels.FoodItemsSummary(fi.Items);
                costCategory = prev.CostCategory;
                price = prev.Price;
            }
            else if (fi != null)
            {
                code = fi.Code;
                itemsSummary = Labels.FoodItemsSummary(fi.Items);
                costCategory = fi.CostCategory.ToString();
                price = fi.CostCategory == CostCategory.Free ? 0m : fi.Price;
            }
            else
            {
                code = prev?.FoodCode ?? "";
                itemsSummary = prev?.ItemsSummary ?? "";
                costCategory = prev?.CostCategory ?? (o.Division?.ToString() ?? "");
                price = prev?.Price ?? 0m;
            }

            var dayNum = i.DayNumber <= 0 ? 1 : i.DayNumber;
            o.PlanItems.Add(new MealPlanItem
            {
                DayNumber = dayNum, Slot = i.Slot, FoodItemId = i.FoodItemId, FoodCode = code,
                FoodName = i.FoodName?.Trim() ?? "", ItemsSummary = itemsSummary, CostCategory = costCategory, Price = price,
                Quantity = i.Quantity, Unit = string.IsNullOrWhiteSpace(i.Unit) ? "serving" : i.Unit, Calories = i.Calories, Instruction = i.Instruction ?? ""
            });
        }
    }

    public async Task SavePlanAsync(SavePlanRequest req, CancellationToken ct)
    {
        var o = await OrderAsync(req.OrderId, ct);
        if (o.Frozen) throw new AppException("This chart is already frozen.");
        if (req.PlanningMode.HasValue && req.PlanningMode.Value != o.PlanningMode)
        {
            if (o.ChartPrescribed) throw new AppException("Planning mode is locked after the chart is first saved.");
            if (req.PlanningMode.Value == PlanningMode.FullDuration && OrderRules.IsIcuOrPostSurgery(o))
                throw new AppException("ICU and Post Surgery patients are planned Day by day.");
            o.PlanningMode = req.PlanningMode.Value;
        }

        var draft = !req.SendToNurse && (o.Mode == FeedingMode.Oral || o.Mode == FeedingMode.Npo);
        var maxDay = Math.Max(1, o.Days);
        var inputs = req.Items ?? new();
        if (inputs.Any(i => (i.DayNumber <= 0 ? 1 : i.DayNumber) > maxDay))
            throw new AppException($"Day number must be between 1 and {maxDay}.");

        var oldSnapshots = o.PlanItems.Where(x => x.FoodItemId.HasValue).GroupBy(x => x.FoodItemId!.Value).ToDictionary(g => g.Key, g => g.First());
        _db.MealPlanItems.RemoveRange(o.PlanItems);
        o.PlanItems.Clear();
        await AddPlanItemsAsync(o, inputs, oldSnapshots, ct);

        if (!draft) ValidateRequiredDays(o, o.PlanItems);

        o.AssessmentJson = string.IsNullOrWhiteSpace(req.AssessmentJson) ? "{}" : req.AssessmentJson;
        o.AssignedDietitianId ??= _me.Id;
        if (draft) { await _audit.LogAsync("ChartDraftSaved", $"{o.Patient.Uhid}: {Labels.Summary(o)}", o.PatientId, o.Patient.Uhid, ct: ct); await _db.SaveChangesAsync(ct); return; }          // draft: nothing is sent to anyone yet

        o.ChartPrescribed = true;
        o.Confirmation = o.Mode == FeedingMode.Oral ? ConfirmationStatus.Pending : ConfirmationStatus.NotApplicable;

        if (o.Mode == FeedingMode.Oral)
            Notify.ToRole(_db, UserRole.Nurse, "Confirm diet category",
                $"{o.Patient.Name} ({o.Patient.Uhid}) · {Labels.Summary(o)}", "order", o.Id, o.Patient.WardId);
        else if (o.Mode == FeedingMode.Npo)
            Notify.ToRole(_db, UserRole.Nurse, "NPO instruction", $"{o.Patient.Name} ({o.Patient.Uhid}) · {o.SubType}", "order", o.Id, o.Patient.WardId);
        await _audit.LogAsync("ChartSentToNurse", $"{o.Patient.Uhid}: {Labels.Summary(o)}", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task SetPlanningModeAsync(int orderId, PlanningMode mode, CancellationToken ct)
    {
        var o = await OrderAsync(orderId, ct);
        if (o.Frozen || o.ChartPrescribed) throw new AppException("Planning mode is locked after the chart is first saved.");
        if (!Enum.IsDefined(mode) || mode == 0) throw new AppException("Invalid planning mode.");
        if (o.PlanningMode == mode) return;
        if (mode == PlanningMode.FullDuration && OrderRules.IsIcuOrPostSurgery(o))
            throw new AppException("ICU and Post Surgery patients are planned Day by day.");
        o.PlanningMode = mode;
        await _db.SaveChangesAsync(ct);
    }

    private static string SlotSig(IEnumerable<(int? FoodItemId, string FoodName, decimal Qty, string Unit, int Cal, string Instr)> xs) =>
        string.Join(";", xs.OrderBy(x => x.FoodItemId ?? 0).ThenBy(x => x.FoodName).Select(x =>
            $"{x.FoodItemId?.ToString() ?? ""}|{x.FoodName.Trim()}|{x.Qty:0.##}|{x.Unit.Trim()}|{x.Cal}|{x.Instr.Trim()}"));

    private static string LockedSlotError(int day, MealSlot slot, MealTracking? meal) =>
        meal != null && meal.Stage >= MealStage.Dispatched
            ? $"Day {day} {Labels.Slot(slot)} is already dispatched and cannot be modified."
            : $"Day {day} {Labels.Slot(slot)} serving time has started ({OrderRules.SlotStart(slot):hh\\:mm}). Editing is locked.";

    private static string ItemSig(MealPlanItem i) =>
        $"{i.FoodItemId?.ToString() ?? ""}|{i.FoodName.Trim()}|{i.Quantity:0.##}|{i.Unit.Trim()}|{(i.Instruction ?? "").Trim()}";

    /// <summary>After editable slots were rebuilt: an item is "revised" when its slot changed and the item is new / different,
    /// or when it was already flagged and is unchanged. Items of locked slots are never rebuilt, so they keep their flag.</summary>
    private static void ApplyRevisedFlags(List<MealPlanItem> oldItems, List<MealPlanItem> newItems, HashSet<(int Day, MealSlot Slot)> changedSlots)
    {
        var oldSigs = oldItems.GroupBy(i => (i.DayNumber, i.Slot)).ToDictionary(g => g.Key, g => g.Select(ItemSig).ToHashSet());
        var flagged = oldItems.Where(i => i.IsRevisedItem).Select(i => (i.DayNumber, i.Slot, ItemSig(i))).ToHashSet();
        foreach (var n in newItems)
        {
            var key = (n.DayNumber, n.Slot);
            var sig = ItemSig(n);
            var wasFlagged = flagged.Contains((n.DayNumber, n.Slot, sig));
            var isNew = changedSlots.Contains(key) && (!oldSigs.TryGetValue(key, out var set) || !set.Contains(sig));
            n.IsRevisedItem = wasFlagged || isNew;
        }
    }

    public async Task SaveDayAsync(int orderId, SaveDayRequest req, CancellationToken ct)
    {
        var o = await OrderAsync(orderId, ct);
        if (!o.Frozen || o.Mode == FeedingMode.Npo)
            throw new AppException("Saving an individual day is available only after the chart is frozen.");
        var isFullCourse = o.PlanningMode == PlanningMode.FullDuration;
        if (!isFullCourse && !req.Send)
            throw new AppException("Drafts for later days are available only in Full course.");

        var maxDay = Math.Max(1, o.Days);
        if (req.DayNumber < 1 || req.DayNumber > maxDay)
            throw new AppException($"Day number must be between 1 and {maxDay}.");

        var now = DateTime.UtcNow;
        var currentDay = OrderRules.CurrentDayNumber(o, OrderRules.Today());
        if (currentDay == null || req.DayNumber < currentDay.Value)
            throw new AppException("Past days cannot be edited after the chart is frozen.");
        if (req.Items != null && req.Items.Any(i => i.Quantity <= 0))
            throw new AppException("Every menu item needs a quantity greater than 0.");

        if (isFullCourse && !req.Send)
        {
            // draft for a later day of a Full course: stored on the chart only, nothing goes to the nurse or kitchen
            if (OrderRules.DayReleased(o, req.DayNumber))
                throw new AppException($"Day {req.DayNumber} was already sent. Use Revise to change it.");
            var draftSnapshots = o.PlanItems.Where(x => x.FoodItemId.HasValue).GroupBy(x => x.FoodItemId!.Value).ToDictionary(g => g.Key, g => g.First());
            var draftOld = o.PlanItems.Where(i => i.DayNumber == req.DayNumber).ToList();
            _db.MealPlanItems.RemoveRange(draftOld);
            foreach (var it in draftOld) o.PlanItems.Remove(it);
            await AddPlanItemsAsync(o, (req.Items ?? new()).Select(i => i with { DayNumber = req.DayNumber }).ToList(), draftSnapshots, ct);
            await _audit.LogAsync("DayDraftSaved", $"{o.Patient.Uhid}: Day {req.DayNumber}", o.PatientId, o.Patient.Uhid, ct: ct);
            await _db.SaveChangesAsync(ct);
            return;
        }
        if (isFullCourse && req.DayNumber != currentDay.Value)
            throw new AppException("Only today's day can be sent to the nurse. Save the other days as drafts.");
        if (req.Items == null || req.Items.Count == 0)
            throw new AppException($"Add at least one meal item for Day {req.DayNumber}.");

        // meals of this day that can no longer be edited (dispatched, or more than 10 minutes since they were sent to the kitchen)
        var lockedMeals = o.Meals.Where(m => m.Day == req.DayNumber && OrderRules.IsMealLocked(o, m, now)).ToDictionary(m => m.Slot);

        var dayInputs = req.Items.Select(i => i with { DayNumber = req.DayNumber }).ToList();
        var oldBySlot = o.PlanItems.Where(i => i.DayNumber == req.DayNumber).GroupBy(i => i.Slot).ToDictionary(g => g.Key, g => g.ToList());
        var newBySlot = dayInputs.GroupBy(i => i.Slot).ToDictionary(g => g.Key, g => g.ToList());

        string OldSig(MealSlot slot) => oldBySlot.TryGetValue(slot, out var ox)
            ? SlotSig(ox.Select(i => (i.FoodItemId, i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction)))
            : "";
        string NewSig(MealSlot slot) => newBySlot.TryGetValue(slot, out var nx)
            ? SlotSig(nx.Select(i => (i.FoodItemId, i.FoodName ?? "", i.Quantity, string.IsNullOrWhiteSpace(i.Unit) ? "serving" : i.Unit, i.Calories, i.Instruction ?? "")))
            : "";

        foreach (var (slot, meal) in lockedMeals)
            if (OldSig(slot) != NewSig(slot))
                throw new AppException(LockedSlotError(req.DayNumber, slot, meal));

        var oldSnapshots = o.PlanItems.Where(x => x.FoodItemId.HasValue).GroupBy(x => x.FoodItemId!.Value).ToDictionary(g => g.Key, g => g.First());
        var editableOld = o.PlanItems.Where(i => i.DayNumber == req.DayNumber && !lockedMeals.ContainsKey(i.Slot)).ToList();
        var oldCopy = editableOld.Select(i => new MealPlanItem { DayNumber = i.DayNumber, Slot = i.Slot, FoodItemId = i.FoodItemId, FoodName = i.FoodName, Quantity = i.Quantity, Unit = i.Unit, Instruction = i.Instruction, IsRevisedItem = i.IsRevisedItem }).ToList();
        _db.MealPlanItems.RemoveRange(editableOld);
        foreach (var it in editableOld) o.PlanItems.Remove(it);

        var editableInputs = dayInputs.Where(i => !lockedMeals.ContainsKey(i.Slot)).ToList();
        await AddPlanItemsAsync(o, editableInputs, oldSnapshots, ct);
        var changedExisting = o.Meals.Where(m => m.Day == req.DayNumber && !lockedMeals.ContainsKey(m.Slot) && OldSig(m.Slot) != NewSig(m.Slot)).Select(m => (m.Day, m.Slot)).ToHashSet();
        ApplyRevisedFlags(oldCopy, o.PlanItems.Where(i => i.Id == 0 && i.DayNumber == req.DayNumber).ToList(), changedExisting);

        // update meal rows in place (keeps prepared / dispatched progress); new slots are sent to the kitchen now
        var editableSlots = newBySlot.Keys.Where(s => !lockedMeals.ContainsKey(s)).ToHashSet();
        foreach (var m in o.Meals.Where(m => m.Day == req.DayNumber && !lockedMeals.ContainsKey(m.Slot) && !editableSlots.Contains(m.Slot)).ToList())
        {
            _db.MealTrackings.Remove(m);
            o.Meals.Remove(m);
        }
        foreach (var slot in editableSlots)
        {
            var existing = o.Meals.FirstOrDefault(m => m.Day == req.DayNumber && m.Slot == slot);
            if (existing == null)
                o.Meals.Add(new MealTracking { Day = req.DayNumber, Slot = slot, SentToKitchenAtUtc = OrderRules.ReleaseTimeUtc(o, req.DayNumber, now) });
            else if (OldSig(slot) != NewSig(slot))
                existing.IsRevised = true;
        }

        var msg = $"Day {req.DayNumber} diet plan added for {o.Patient.Name} ({o.Patient.Uhid})";
        Notify.ToRole(_db, UserRole.Nurse, msg, Labels.Summary(o), "order", o.Id, o.Patient.WardId);
        Notify.ToRole(_db, UserRole.Kitchen, msg, Labels.Summary(o), "order", o.Id);
        await _audit.LogAsync("DayPlanAdded", $"{o.Patient.Uhid}: Day {req.DayNumber}", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    private static string SerializeSnapshot(IEnumerable<MealPlanItem> items) =>
        System.Text.Json.JsonSerializer.Serialize(items
            .OrderBy(i => i.DayNumber).ThenBy(i => i.Slot).ThenBy(i => i.Id)
            .Select(i => new
            {
                i.DayNumber, Slot = Labels.Slot(i.Slot), i.FoodItemId, i.FoodCode,
                i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction
            }));

    /// <summary>Revise = edit the assessment fields and / or the menu of an already saved chart. Works at every status:
    /// before the freeze it only updates the chart (status and nurse confirmation stay as they are); after the freeze
    /// each meal slot can be edited until 10 minutes after it was sent to the kitchen.</summary>
    public async Task RevisePlanAsync(int orderId, RevisePlanRequest req, CancellationToken ct)
    {
        var o = await OrderAsync(orderId, ct);
        if (o.Mode == FeedingMode.Npo) throw new AppException("NPO instructions cannot be revised here.");
        if (!o.ChartPrescribed) throw new AppException("Save the chart first. Revise is available after the first save.");

        var maxDay = Math.Max(1, o.Days);
        var inputs = req.Items ?? new();
        if (inputs.Any(i => i.DayNumber < 1 || i.DayNumber > maxDay))
            throw new AppException($"Day number must be between 1 and {maxDay}.");
        if (inputs.Any(i => i.Quantity <= 0))
            throw new AppException("Every menu item needs a quantity greater than 0.");

        var assessChanged = !string.IsNullOrWhiteSpace(req.AssessmentJson) && req.AssessmentJson != o.AssessmentJson;

        // ── before the freeze: update the chart in place, nothing else changes ──
        if (!o.Frozen)
        {
            if (o.Mode == FeedingMode.Oral && o.Confirmation == ConfirmationStatus.Declined)
                throw new AppException("The patient declined the category. Send the revised chart to the nurse instead.");
            var oldBySlotBefore = o.PlanItems.GroupBy(i => (i.DayNumber, i.Slot))
                .ToDictionary(g => g.Key, g => SlotSig(g.Select(i => (i.FoodItemId, i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction))));
            var snapshots = o.PlanItems.Where(x => x.FoodItemId.HasValue).GroupBy(x => x.FoodItemId!.Value).ToDictionary(g => g.Key, g => g.First());
            _db.MealPlanItems.RemoveRange(o.PlanItems);
            o.PlanItems.Clear();
            await AddPlanItemsAsync(o, inputs, snapshots, ct);
            ValidateRequiredDays(o, o.PlanItems);
            if (assessChanged) o.AssessmentJson = req.AssessmentJson!;
            var newBySlotBefore = o.PlanItems.GroupBy(i => (i.DayNumber, i.Slot))
                .ToDictionary(g => g.Key, g => SlotSig(g.Select(i => (i.FoodItemId, i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction))));
            var menuChanged = oldBySlotBefore.Count != newBySlotBefore.Count
                || oldBySlotBefore.Any(kv => !newBySlotBefore.TryGetValue(kv.Key, out var nv) || nv != kv.Value);
            if (o.Mode == FeedingMode.Oral && o.Confirmation == ConfirmationStatus.Confirmed && menuChanged)
            {
                o.Confirmation = ConfirmationStatus.Pending;
                Notify.ToRole(_db, UserRole.Nurse, "Revised plan needs your confirmation", $"{o.Patient.Name} ({o.Patient.Uhid}) · {Labels.Summary(o)}", "order", o.Id, o.Patient.WardId);
            }
            else
            {
                Notify.ToRole(_db, UserRole.Nurse, "Diet chart revised", $"{o.Patient.Name} ({o.Patient.Uhid}) · {Labels.Summary(o)}", "order", o.Id, o.Patient.WardId);
            }
            await _audit.LogAsync("ChartRevisedBeforeFreeze", $"{o.Patient.Uhid}: {Labels.Summary(o)}", o.PatientId, o.Patient.Uhid, ct: ct);
            await _db.SaveChangesAsync(ct);
            return;
        }

        // ── after the freeze: slot by slot, until each meal's serving time starts ──
        var now = DateTime.UtcNow;
        var today = OrderRules.Today();
        var currentDay = OrderRules.CurrentDayNumber(o, today)
            ?? throw new AppException("This order has no active or future days remaining to revise.");

        bool IsLockedSlot(int d, MealSlot sl) =>
            d < currentDay || OrderRules.IsMealLocked(o, o.Meals.FirstOrDefault(m => m.Day == d && m.Slot == sl), now);

        var oldBySlot = o.PlanItems.GroupBy(i => (i.DayNumber, i.Slot)).ToDictionary(g => g.Key, g => g.ToList());
        var newBySlot = inputs.GroupBy(i => (i.DayNumber, i.Slot)).ToDictionary(g => g.Key, g => g.ToList());
        var allKeys = oldBySlot.Keys.Union(newBySlot.Keys).OrderBy(k => k.Item1).ThenBy(k => k.Item2).ToList();

        var changedPairs = new List<(int Day, MealSlot Slot)>();
        foreach (var k in allKeys)
        {
            var oldSig = oldBySlot.TryGetValue(k, out var ox)
                ? SlotSig(ox.Select(i => (i.FoodItemId, i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction)))
                : "";
            var newSig = newBySlot.TryGetValue(k, out var nx)
                ? SlotSig(nx.Select(i => (i.FoodItemId, i.FoodName ?? "", i.Quantity, string.IsNullOrWhiteSpace(i.Unit) ? "serving" : i.Unit, i.Calories, i.Instruction ?? "")))
                : "";
            if (oldSig == newSig) continue;
            if (k.Item1 < currentDay)
                throw new AppException($"Day {k.Item1} {Labels.Slot(k.Item2)} is a past day and cannot be revised.");
            if (IsLockedSlot(k.Item1, k.Item2))
                throw new AppException(LockedSlotError(k.Item1, k.Item2, o.Meals.FirstOrDefault(m => m.Day == k.Item1 && m.Slot == k.Item2)));
            changedPairs.Add(k);
        }

        if (changedPairs.Count == 0 && !assessChanged)
            throw new AppException("No changes made to any editable field or meal slot.");

        if (assessChanged) o.AssessmentJson = req.AssessmentJson!;

        // fields-only revision: no menu change, so no new plan version and nothing for the kitchen
        if (changedPairs.Count == 0)
        {
            await _audit.LogAsync("Dietitian fields revised", $"{o.Patient.Uhid}: {Labels.Summary(o)}", o.PatientId, o.Patient.Uhid, ct: ct);
            await _db.SaveChangesAsync(ct);
            return;
        }

        var oldSnapshots = o.PlanItems.Where(x => x.FoodItemId.HasValue).GroupBy(x => x.FoodItemId!.Value).ToDictionary(g => g.Key, g => g.First());
        var prevSnapshotJson = SerializeSnapshot(o.PlanItems);

        if (!await _db.PlanVersions.AnyAsync(v => v.DietOrderId == o.Id, ct))
        {
            _db.PlanVersions.Add(new PlanVersion
            {
                DietOrderId = o.Id,
                VersionNumber = Math.Max(1, o.CurrentVersion),
                RevisedByUserId = o.AssignedDietitianId ?? _me.Id,
                RevisedAtUtc = o.FrozenAtUtc ?? o.CreatedAt,
                SnapshotJson = prevSnapshotJson,
                ChangedSlots = "Initial frozen plan"
            });
        }

        // Replace only editable items cleanly while preserving locked items verbatim
        var editableOld = o.PlanItems.Where(i => !IsLockedSlot(i.DayNumber, i.Slot)).ToList();
        var oldCopy = editableOld.Select(i => new MealPlanItem { DayNumber = i.DayNumber, Slot = i.Slot, FoodItemId = i.FoodItemId, FoodName = i.FoodName, Quantity = i.Quantity, Unit = i.Unit, Instruction = i.Instruction, IsRevisedItem = i.IsRevisedItem }).ToList();
        _db.MealPlanItems.RemoveRange(editableOld);
        foreach (var it in editableOld) o.PlanItems.Remove(it);

        var editableInputs = inputs.Where(i => !IsLockedSlot(i.DayNumber, i.Slot)).ToList();
        await AddPlanItemsAsync(o, editableInputs, oldSnapshots, ct);
        // only slots that already went to the kitchen carry a "revised" mark; drafts of later days are plain edits
        var releasedChanged = changedPairs.Where(p => o.Meals.Any(m => m.Day == p.Day && m.Slot == p.Slot)).ToHashSet();
        ApplyRevisedFlags(oldCopy, o.PlanItems.Where(i => i.Id == 0).ToList(), releasedChanged);
        ValidateRequiredDays(o, o.PlanItems);

        foreach (var (day, slot) in changedPairs)
        {
            var meal = o.Meals.FirstOrDefault(m => m.Day == day && m.Slot == slot);
            var hasItemsNow = newBySlot.ContainsKey((day, slot));
            // a later day of a Full course that was never sent is only a draft: no meal row, nothing for nurse / kitchen
            var draftDay = meal == null && day > currentDay && !OrderRules.DayReleased(o, day);
            if (draftDay) continue;
            if (hasItemsNow)
            {
                if (meal != null)
                    meal.IsRevised = true;
                else
                    o.Meals.Add(new MealTracking { Day = day, Slot = slot, IsRevised = true, SentToKitchenAtUtc = OrderRules.ReleaseTimeUtc(o, day, now) });
            }
            else if (meal != null)
            {
                _db.MealTrackings.Remove(meal);
                o.Meals.Remove(meal);
            }
        }

        o.CurrentVersion = Math.Max(1, o.CurrentVersion) + 1;
        var changedSummary = string.Join(", ", changedPairs
            .GroupBy(p => p.Day)
            .OrderBy(g => g.Key)
            .Select(g => $"Day {g.Key} ({string.Join(", ", g.Select(x => Labels.Slot(x.Slot)))})"));

        var changedItems = o.PlanItems.Where(i => changedPairs.Contains((i.DayNumber, i.Slot))).ToList();
        _db.PlanVersions.Add(new PlanVersion
        {
            DietOrderId = o.Id,
            VersionNumber = o.CurrentVersion,
            RevisedByUserId = _me.Id,
            RevisedAtUtc = DateTime.UtcNow,
            SnapshotJson = SerializeSnapshot(changedItems),
            ChangedSlots = changedSummary
        });

        var releasedSummary = string.Join(", ", releasedChanged.GroupBy(p => p.Day).OrderBy(g => g.Key)
            .Select(g => $"Day {g.Key} ({string.Join(", ", g.Select(x => Labels.Slot(x.Slot)))})"));
        if (releasedSummary.Length > 0)
        {
            var msg = $"Revised plan: {o.Patient.Name} ({o.Patient.Uhid}) – {releasedSummary}";
            Notify.ToRole(_db, UserRole.Nurse, msg, Labels.Summary(o), "order", o.Id, o.Patient.WardId);
            Notify.ToRole(_db, UserRole.Kitchen, msg, Labels.Summary(o), "order", o.Id);
        }
        await _audit.LogAsync($"Diet plan revised (v{o.CurrentVersion})", $"{o.Patient.Uhid}: {changedSummary}", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task FreezeAsync(int orderId, CancellationToken ct)
    {
        var o = await OrderAsync(orderId, ct);
        if (!o.ChartPrescribed) throw new AppException("Prescribe the chart first.");
        if (o.Mode == FeedingMode.Npo) throw new AppException("An NPO instruction is completed when the nurse acknowledges it.");
        if (o.Mode == FeedingMode.Oral && o.Confirmation != ConfirmationStatus.Confirmed)
            throw new AppException("The nurse has not confirmed the category with the patient yet.");
        if (o.Frozen) return;

        ValidateRequiredDays(o, o.PlanItems);

        var frozenAt = DateTime.UtcNow;
        o.Frozen = true;
        o.FrozenAtUtc = frozenAt;

        // today's meals are "sent to the kitchen" at the freeze; the dietitian can edit a meal until its serving time starts
        var sendDay = OrderRules.CurrentDayNumber(o, OrderRules.Today()) ?? 1;
        foreach (var day in Enumerable.Range(1, o.Days))
        {
            // Full course: only today's day goes out at the freeze, the other days stay drafts until the dietitian sends them
            if (o.PlanningMode == PlanningMode.FullDuration && day != sendDay) continue;
            foreach (var slot in OrderRules.SlotsForDay(o, day))
                o.Meals.Add(new MealTracking { Day = day, Slot = slot, SentToKitchenAtUtc = OrderRules.ReleaseTimeUtc(o, day, frozenAt) });
        }
        Notify.ToRole(_db, UserRole.Kitchen, "Chart sent to kitchen", $"{o.Patient.Name} · {Labels.Summary(o)}", "order", o.Id);
        await _audit.LogAsync("ChartFrozen", $"{o.Patient.Uhid}: sent to kitchen", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    // ───────── Nurse ─────────
    public async Task ConfirmAsync(ConfirmRequest req, CancellationToken ct)
    {
        var o = await OrderAsync(req.OrderId, ct);
        if (o.Mode != FeedingMode.Oral || !o.ChartPrescribed) throw new AppException("Nothing to confirm for this order.");
        if (o.Frozen) throw new AppException("This chart is already frozen.");

        if (req.Accept)
        {
            o.Confirmation = ConfirmationStatus.Confirmed;
            Notify.ToRole(_db, UserRole.Dietitian, "Category confirmed", $"{o.Patient.Name}: ready to freeze", "order", o.Id);
        }
        else
        {
            o.Confirmation = ConfirmationStatus.Declined;
            var text = string.IsNullOrWhiteSpace(req.Reason)
                ? $"Patient declined the {Labels.Division(o.Division)} category for {o.DietName}. Can the category be changed?"
                : req.Reason.Trim();
            // joins the patient's existing Nurse ↔ Dietitian chat, or starts it
            var q = await QueryThreads.RaiseAsync(_db, _me.Id, UserRole.Nurse, UserRole.Dietitian, o.PatientId, null, text, ct, "Patient declined diet category");
            await _db.SaveChangesAsync(ct);
            o.DeclinedQueryId = q.Id;
            Notify.ToRole(_db, UserRole.Dietitian, "Patient declined category", $"{o.Patient.Name}: {text}", "query", q.Id);
        }
        await _audit.LogAsync(req.Accept ? "NurseConfirmed" : "NurseDeclined", $"{o.Patient.Uhid}: {Labels.Division(o.Division)}", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task AcknowledgeNpoAsync(int orderId, CancellationToken ct)
    {
        var o = await OrderAsync(orderId, ct);
        if (o.Mode != FeedingMode.Npo || !o.ChartPrescribed) throw new AppException("No NPO instruction to acknowledge.");
        if (o.NpoAcknowledged) return;
        o.NpoAcknowledged = true;
        o.Frozen = true;                       // NPO: the order is complete once the nurse acknowledges (nothing goes to the kitchen)
        o.FrozenAtUtc = DateTime.UtcNow;
        await _audit.LogAsync("NpoAcknowledged", $"{o.Patient.Uhid}: {o.SubType}", o.PatientId, o.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    // ───────── Boards ─────────
    public async Task<List<MealRowDto>> MealsAsync(string? stage, CancellationToken ct)
    {
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        var all = wards == null;
        var ids = wards ?? new List<int>();
        var today = OrderRules.Today();

        var orders = await _db.DietOrders
            .Include(o => o.Patient).ThenInclude(p => p.Ward)
            .Include(o => o.PlanItems).ThenInclude(i => i.FoodItem)
            .Include(o => o.Meals)
            .Where(o => o.IsActive && o.Frozen && o.Mode != FeedingMode.Npo && (all || ids.Contains(o.Patient.WardId)))
            .ToListAsync(ct);

        var rows = new List<MealRowDto>();
        foreach (var o in orders)
        {
            var day = OrderRules.CurrentDayNumber(o, today);
            if (day == null) continue;
            foreach (var m in o.Meals.Where(m => m.Day == day.Value).OrderBy(m => m.Slot))
            {
                var codes = string.Join(", ", o.PlanItems.Where(i => i.DayNumber == day.Value && i.Slot == m.Slot && (!string.IsNullOrEmpty(i.FoodCode) || i.FoodItem != null))
                    .Select(i => !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : i.FoodItem!.Code));
                rows.Add(new MealRowDto(m.Id, o.Id, o.PatientId, o.Patient.Name, o.Patient.Uhid, o.Patient.Ward.Name, Labels.Bed(o.Patient.Bed),
                    m.Day, Labels.Slot(m.Slot), OrderRules.FoodFor(o, m.Day, m.Slot), codes, m.Stage.ToString(),
                    m.Response == ConsumptionResponse.None ? null : Labels.Response(m.Response), m.Reason, m.DispatchReportId,
                    o.Patient.IpNo, o.Patient.Condition, m.DeliveredAtUtc, m.ReceivedAtUtc, m.ReportedAtUtc,
                    m.IsRevised && m.Stage < MealStage.Delivered));
            }
        }
        if (!string.IsNullOrWhiteSpace(stage) && Enum.TryParse<MealStage>(stage, true, out var st))
            rows = rows.Where(r => r.Stage == st.ToString()).ToList();
        return rows.OrderBy(r => r.Ward).ThenBy(r => r.Bed).ToList();
    }

    // ───────── Kitchen / Transport reads ─────────
    public async Task<List<ProductionLineDto>> ProductionAsync(CancellationToken ct)
    {
        var today = OrderRules.Today();
        var orders = await _db.DietOrders
            .Include(o => o.Patient).ThenInclude(p => p.Ward).ThenInclude(w => w.Department)
            .Include(o => o.PlanItems).ThenInclude(i => i.FoodItem)
            .Include(o => o.Meals).ThenInclude(m => m.ReceivedBy)
            .Include(o => o.Meals).ThenInclude(m => m.DispatchReport).ThenInclude(r => r!.AcknowledgedBy)
            .Where(o => o.IsActive && o.Frozen && o.Mode != FeedingMode.Npo).ToListAsync(ct);

        var rows = new List<ProductionLineDto>();
        foreach (var o in orders)
        {
            var day = OrderRules.CurrentDayNumber(o, today);
            if (day == null) continue;
            foreach (var m in o.Meals.Where(x => x.Day == day.Value))
                foreach (var it in o.PlanItems.Where(i => i.DayNumber == day.Value && i.Slot == m.Slot))
                    rows.Add(new ProductionLineDto(m.Id, o.Id, o.PatientId, Labels.Slot(m.Slot), o.Patient.Ward.Name, o.Patient.WardId,
                        o.Patient.Ward.Department.Name, m.Stage.ToString(), !string.IsNullOrEmpty(it.FoodCode) ? it.FoodCode : (it.FoodItem?.Code ?? "—"), it.FoodName, it.Quantity, it.Unit,
                        (it.Instruction ?? "").Trim(),
                        m.PreparedAtUtc, m.DispatchedAtUtc, m.DeliveredAtUtc, m.ReceivedAtUtc, m.ReceivedBy?.FullName,
                        m.DispatchReportId, m.DispatchReport?.AcknowledgedAtUtc != null, m.DispatchReport?.AcknowledgedBy?.FullName, m.DispatchReport?.AcknowledgedAtUtc,
                        m.IsRevised && m.Stage < MealStage.Dispatched, it.IsRevisedItem && m.IsRevised && m.Stage < MealStage.Dispatched, o.Mode.ToString()));
        }
        return rows;
    }

    public async Task<List<BatchDto>> BatchesAsync(string kind, DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var transport = string.Equals(kind, "transport", StringComparison.OrdinalIgnoreCase);
        var meals = await _db.MealTrackings
            .Include(m => m.ReceivedBy)
            .Include(m => m.DispatchReport)
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems)
            .Include(m => m.DietOrder).ThenInclude(o => o.Patient).ThenInclude(p => p.Ward).ThenInclude(w => w.Department)
            .Where(m => transport ? m.DispatchedAtUtc != null : m.PreparedAtUtc != null).ToListAsync(ct);

        static DateOnly Ist(DateTime t) => DateOnly.FromDateTime(t.AddHours(5.5));
        DateTime Key(MealTracking m) => transport ? m.DispatchedAtUtc!.Value : m.PreparedAtUtc!.Value;
        var f = from ?? OrderRules.Today().AddDays(-30);
        var t2 = to ?? OrderRules.Today();

        return meals.Where(m => Ist(Key(m)) >= f && Ist(Key(m)) <= t2)
            .GroupBy(m => (Date: Ist(Key(m)), m.Slot))
            .OrderByDescending(g => g.Key.Date).ThenByDescending(g => g.Key.Slot)
            .Select(g =>
            {
                var reports = g.Select(m => m.DispatchReport).Where(r => r != null).Distinct().ToList();
                var acked = reports.Where(r => r!.AcknowledgedAtUtc != null).OrderBy(r => r!.AcknowledgedAtUtc).ToList();
                DateTime? ackAt = reports.Count > 0 && acked.Count == reports.Count ? acked.Last()!.AcknowledgedAtUtc : null;
                var totalQty = g.SelectMany(x => x.DietOrder.PlanItems.Where(i => i.DayNumber == x.Day && i.Slot == x.Slot)).Sum(i => i.Quantity);
                return new BatchDto(
                    g.Key.Date, Labels.Slot(g.Key.Slot), g.Count(),
                    g.Min(x => x.PreparedAtUtc), g.Min(x => x.DispatchedAtUtc), ackAt, totalQty,
                    g.GroupBy(x => x.DietOrder.Patient.Ward).OrderBy(w => w.Key.Name)
                     .Select(w => new BatchWardDto(w.Key.Department.Name, w.Key.Name, w.Count(),
                         w.All(x => x.DeliveredAtUtc != null) ? w.Max(x => x.DeliveredAtUtc) : null,
                         w.All(x => x.ReceivedAtUtc != null) ? w.Max(x => x.ReceivedAtUtc) : null,
                         w.Select(x => x.ReceivedBy?.FullName).FirstOrDefault(n => n != null))).ToList());
            })
            .ToList();
    }

    /// <summary>Kitchen history: one row per date + meal session with the foods prepared (and the dietitian's cooking instruction),
    /// when the dispatch report went to transport and who acknowledged it.</summary>
    public async Task<List<KitchenHistoryRowDto>> KitchenHistoryAsync(DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var meals = await _db.MealTrackings
            .Include(m => m.DispatchReport).ThenInclude(r => r!.AcknowledgedBy)
            .Include(m => m.DietOrder).ThenInclude(o => o.PlanItems).ThenInclude(i => i.FoodItem)
            .Where(m => m.PreparedAtUtc != null).ToListAsync(ct);
        var f = from ?? OrderRules.Today().AddDays(-30);
        var t2 = to ?? OrderRules.Today();
        var approvals = await _db.SensoryApprovals
            .Where(a => a.Date >= f && a.Date <= t2)
            .ToDictionaryAsync(a => (a.Date, a.Slot), a => (DateTime?)a.ApprovedAtUtc, ct);

        var rows = new List<KitchenHistoryRowDto>();
        foreach (var g in meals.GroupBy(m => (Date: m.DietOrder.StartDate.AddDays(m.Day - 1), m.Slot))
                     .Where(g => g.Key.Date >= f && g.Key.Date <= t2)
                     .OrderByDescending(g => g.Key.Date).ThenBy(g => g.Key.Slot))
        {
            var foods = g.SelectMany(m => m.DietOrder.PlanItems.Where(i => i.DayNumber == m.Day && i.Slot == m.Slot))
                .GroupBy(i => (Code: !string.IsNullOrEmpty(i.FoodCode) ? i.FoodCode : (i.FoodItem?.Code ?? "-"), i.FoodName, Instr: (i.Instruction ?? "").Trim(), i.Unit))
                .OrderBy(x => x.Key.Code).ThenBy(x => x.Key.Instr)
                .Select(x => new KitchenHistoryFoodDto(x.Key.Code, x.Key.FoodName, x.Sum(i => i.Quantity), x.Key.Unit, x.Key.Instr)).ToList();
            var reports = g.Select(m => m.DispatchReport).Where(r => r != null).Distinct().ToList();
            var acked = reports.Where(r => r!.AcknowledgedAtUtc != null).OrderBy(r => r!.AcknowledgedAtUtc).ToList();
            approvals.TryGetValue((g.Key.Date, g.Key.Slot), out var approvedAt);
            rows.Add(new KitchenHistoryRowDto(g.Key.Date, Labels.Slot(g.Key.Slot),
                g.Where(m => m.PreparedAtUtc != null).Select(m => m.PreparedAtUtc).Min(),
                approvedAt,
                g.Where(m => m.DispatchedAtUtc != null).Select(m => m.DispatchedAtUtc).Min(),
                reports.Count > 0 && acked.Count == reports.Count ? acked.Last()!.AcknowledgedAtUtc : null,
                reports.Count > 0 && acked.Count == reports.Count ? acked.Last()!.AcknowledgedBy?.FullName : null,
                foods));
        }
        return rows;
    }

    private async Task<List<MealTracking>> LoadMealsAsync(List<int> ids, CancellationToken ct)
    {
        var meals = await _db.MealTrackings
            .Include(m => m.DietOrder).ThenInclude(o => o.Patient)
            .Include(m => m.DispatchReport)
            .Where(m => ids.Contains(m.Id)).ToListAsync(ct);
        if (meals.Count == 0) throw new AppException("No meals selected.");
        return meals;
    }

    // ───────── Kitchen ─────────
    public async Task PrepareAsync(List<int> mealIds, CancellationToken ct)
    {
        var preparedOral = new List<MealTracking>();
        foreach (var m in await LoadMealsAsync(mealIds, ct))
        {
            if (m.Stage != MealStage.Pending) continue;
            m.Stage = MealStage.Prepared;
            m.PreparedAtUtc = DateTime.UtcNow;
            if (m.DietOrder.Mode == FeedingMode.Oral) preparedOral.Add(m);
        }

        foreach (var g in preparedOral.GroupBy(m => (Date: m.DietOrder.StartDate.AddDays(m.Day - 1), m.Slot)))
        {
            var approved = await _db.SensoryApprovals.AnyAsync(a => a.Date == g.Key.Date && a.Slot == g.Key.Slot, ct);
            if (approved) continue;
            var slotLabel = Labels.Slot(g.Key.Slot);
            var body = $"Kitchen requested a sensory check for {slotLabel}.";
            var todayUtc = DateTime.UtcNow.AddHours(5.5).Date.AddHours(-5.5);
            var exists = await _db.Notifications.AnyAsync(n =>
                n.Role == UserRole.Dietitian && n.Title == "Sensory check requested" && n.Body == body && !n.IsRead && n.CreatedAt >= todayUtc, ct);
            if (!exists)
                Notify.ToRole(_db, UserRole.Dietitian, "Sensory check requested", body, "info");
        }

        await _db.SaveChangesAsync(ct);
    }

    public async Task<int> DispatchAsync(DispatchRequest req, CancellationToken ct)
    {
        var meals = (await LoadMealsAsync(req.MealIds, ct)).Where(m => m.Stage == MealStage.Prepared).ToList();
        if (meals.Count == 0) throw new AppException("Only prepared meals can be dispatched.");
        if (meals.Any(m => m.DietOrder.Patient.WardId != req.WardId)) throw new AppException("All meals in a dispatch must belong to the same ward.");

        foreach (var g in meals.Where(m => m.DietOrder.Mode == FeedingMode.Oral)
            .GroupBy(m => (Date: m.DietOrder.StartDate.AddDays(m.Day - 1), m.Slot)))
        {
            if (!await _db.SensoryApprovals.AnyAsync(a => a.Date == g.Key.Date && a.Slot == g.Key.Slot, ct))
                throw new AppException("Awaiting sensory approval for this meal.");
        }

        var report = new DispatchReport { WardId = req.WardId, DispatchedById = _me.Id };
        _db.DispatchReports.Add(report);
        foreach (var m in meals)
        {
            m.Stage = MealStage.Dispatched;
            m.DispatchedAtUtc = DateTime.UtcNow;
            m.DispatchReport = report;
        }
        var slotLabel = Labels.Slot(meals[0].Slot);
        var notifTitle = $"{slotLabel} dispatch report received, awaiting acknowledgement";
        var todayUtc = DateTime.UtcNow.AddHours(5.5).Date.AddHours(-5.5);
        var alreadyNotified = await _db.Notifications.AnyAsync(n =>
            n.Role == UserRole.Transport && n.Kind == "delivery" && !n.IsRead &&
            n.Title == notifTitle && n.CreatedAt >= todayUtc, ct);
        if (!alreadyNotified)
            Notify.ToRole(_db, UserRole.Transport, notifTitle, $"{slotLabel} meals ready for inspection", "delivery", report.Id);
        await _audit.LogAsync("MealsDispatched", $"Ward #{req.WardId}: {meals.Count} meal(s) dispatched", ct: ct);
        await _db.SaveChangesAsync(ct);
        return report.Id;
    }

    // ───────── Transport ─────────
    public async Task AcknowledgeDispatchAsync(AcknowledgeDispatchRequest req, CancellationToken ct)
    {
        var ids = (req.DispatchReportIds ?? new()).Where(id => id > 0).Distinct().ToList();
        if (ids.Count == 0) throw new AppException("No dispatch report selected.");

        var reports = await _db.DispatchReports
            .Include(r => r.Meals)
            .Where(r => ids.Contains(r.Id))
            .ToListAsync(ct);
        if (reports.Count == 0) throw new AppException("Dispatch report not found.", 404);

        if (reports.Any(r => r.Meals.Count == 0 || r.Meals.Any(m => m.Stage < MealStage.Dispatched || m.DispatchedAtUtc == null)))
            throw new AppException("A report that is not yet dispatched cannot be acknowledged.");

        var toAck = reports.Where(r => r.AcknowledgedAtUtc == null).ToList();
        if (toAck.Count == 0) return;

        var now = DateTime.UtcNow;
        foreach (var r in toAck)
        {
            r.AcknowledgedAtUtc = now;
            r.AcknowledgedByUserId = _me.Id;
        }

        var slotLabel = Labels.Slot(toAck.SelectMany(r => r.Meals).First().Slot);
        var ackName = await _db.Users.Where(u => u.Id == _me.Id).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Transport";
        Notify.ToRole(_db, UserRole.Kitchen, $"{slotLabel} acknowledged by {ackName}", $"{slotLabel} dispatch receipt acknowledged", "delivery", toAck[0].Id);
        await _audit.LogAsync("Dispatch acknowledged", slotLabel, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task DeliverAsync(DeliverRequest req, CancellationToken ct)
    {
        var meals = (await LoadMealsAsync(req.MealIds, ct)).Where(m => m.Stage == MealStage.Dispatched).ToList();
        if (meals.Count == 0) throw new AppException("Only dispatched meals can be marked delivered.");
        if (meals.Any(m => m.DispatchReport == null || m.DispatchReport.AcknowledgedAtUtc == null))
            throw new AppException("Acknowledge receipt of the dispatch report before marking wards delivered.");
        foreach (var m in meals)
        {
            m.Stage = MealStage.Delivered;
            m.DeliveredAtUtc = DateTime.UtcNow;
            Notify.ToRole(_db, UserRole.Nurse, "Meal delivered to ward", $"{m.DietOrder.Patient.Name} · {Labels.Slot(m.Slot)}", "delivery", m.Id, m.DietOrder.Patient.WardId);
        }
        await _audit.LogAsync("MealsDelivered", $"{meals.Count} meal(s) delivered", ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    // ───────── Nurse (ward) ─────────
    public async Task ReceiveAsync(int mealId, CancellationToken ct)
    {
        var m = (await LoadMealsAsync(new List<int> { mealId }, ct)).First();
        if (m.Stage != MealStage.Delivered) throw new AppException("This meal has not been delivered to the ward yet.");
        m.Stage = MealStage.Received;
        m.ReceivedAtUtc = DateTime.UtcNow;
        m.ReceivedById = _me.Id;
        await _audit.LogAsync("MealReceived", $"{m.DietOrder.Patient.Uhid}: {Labels.Slot(m.Slot)}", m.DietOrder.PatientId, m.DietOrder.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task ReportConsumptionAsync(ConsumptionRequest req, CancellationToken ct)
    {
        var m = (await LoadMealsAsync(new List<int> { req.MealId }, ct)).First();
        if (m.Stage != MealStage.Received) throw new AppException("Receive the meal before reporting consumption.");
        if (req.Response == ConsumptionResponse.None) throw new AppException("Choose Fully / Partially / Not consumed.");
        if (req.Response != ConsumptionResponse.Fully && string.IsNullOrWhiteSpace(req.Reason))
            throw new AppException("Enter the reason for partial / no consumption.");
        m.Response = req.Response;
        m.Reason = req.Response == ConsumptionResponse.Fully ? null : req.Reason!.Trim();
        m.ReportedAtUtc = DateTime.UtcNow;
        await _audit.LogAsync("ConsumptionRecorded", $"{m.DietOrder.Patient.Uhid}: {Labels.Slot(m.Slot)} - {Labels.Response(req.Response)}", m.DietOrder.PatientId, m.DietOrder.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);
    }

    private static string FormatFeedbackRating(FeedbackRating r) => r == FeedbackRating.VeryGood ? "Very Good" : r.ToString();

    public async Task<List<MealFeedbackDto>> ListFeedbackAsync(CancellationToken ct)
    {
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        var items = await _db.MealFeedbacks
            .Include(f => f.Patient)
            .Include(f => f.SubmittedByNurse)
            .Where(f => wards == null || wards.Contains(f.Patient.WardId))
            .OrderByDescending(f => f.SubmittedAtUtc)
            .ToListAsync(ct);

        return items.Select(f => new MealFeedbackDto(
            f.Id, f.PatientId, f.OrderId, f.DayNumber, Labels.Slot(f.MealSlot),
            FormatFeedbackRating(f.Rating), f.Comment, f.SubmittedByNurseId, f.SubmittedByNurse.FullName, f.SubmittedAtUtc)).ToList();
    }

    public async Task<MealFeedbackDto> SubmitFeedbackAsync(CreateMealFeedbackRequest req, CancellationToken ct)
    {
        var m = await _db.MealTrackings
            .Include(x => x.DietOrder).ThenInclude(o => o.Patient)
            .FirstOrDefaultAsync(x => x.Id == req.MealId, ct)
            ?? throw new AppException("Meal not found.", 404);

        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(m.DietOrder.Patient.WardId))
            throw new AppException("This patient is not in your assigned ward.", 403);

        if (m.Response == ConsumptionResponse.None)
            throw new AppException("Submit the consumption report before submitting food quality feedback.");

        var rawRating = (req.Rating ?? "").Trim();
        var normalized = rawRating.Equals("Very Good", StringComparison.OrdinalIgnoreCase)
            ? nameof(FeedbackRating.VeryGood)
            : rawRating;
        if (!Enum.TryParse<FeedbackRating>(normalized, true, out var rating) || !Enum.IsDefined(rating))
            throw new AppException("Select an overall food quality rating.");

        var comment = string.IsNullOrWhiteSpace(req.Comment) ? null : req.Comment.Trim();
        if (comment != null && comment.Length > 500)
            throw new AppException("Comments cannot exceed 500 characters.");

        var exists = await _db.MealFeedbacks.AnyAsync(
            f => f.PatientId == m.DietOrder.PatientId && f.OrderId == m.DietOrderId && f.DayNumber == m.Day && f.MealSlot == m.Slot, ct);
        if (exists)
            throw new AppException("Food quality feedback has already been submitted for this meal.");

        var nurse = await _db.Users.FirstAsync(u => u.Id == _me.Id, ct);
        var fb = new MealFeedback
        {
            PatientId = m.DietOrder.PatientId,
            OrderId = m.DietOrderId,
            DayNumber = m.Day,
            MealSlot = m.Slot,
            Rating = rating,
            Comment = comment,
            SubmittedByNurseId = nurse.Id,
            SubmittedAtUtc = DateTime.UtcNow
        };
        _db.MealFeedbacks.Add(fb);
        await _audit.LogAsync("Food quality feedback submitted", $"{m.DietOrder.Patient.Uhid}: Day {m.Day} {Labels.Slot(m.Slot)} - {FormatFeedbackRating(rating)}", m.DietOrder.PatientId, m.DietOrder.Patient.Uhid, ct: ct);
        await _db.SaveChangesAsync(ct);

        return new MealFeedbackDto(
            fb.Id, fb.PatientId, fb.OrderId, fb.DayNumber, Labels.Slot(fb.MealSlot),
            FormatFeedbackRating(fb.Rating), fb.Comment, fb.SubmittedByNurseId, nurse.FullName, fb.SubmittedAtUtc);
    }

    public async Task<List<MealFeedbackDto>> PatientFeedbackAsync(int patientId, CancellationToken ct)
    {
        var patient = await _db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == patientId && p.IsAdmitted, ct)
            ?? throw new AppException("Patient not found.", 404);
        var wards = await Scope.WardIdsAsync(_db, _me, ct);
        if (wards != null && !wards.Contains(patient.WardId))
            throw new AppException("This patient is not in your assigned wards.", 403);

        var rows = await _db.MealFeedbacks.AsNoTracking()
            .Include(f => f.SubmittedByNurse)
            .Where(f => f.PatientId == patientId)
            .OrderBy(f => f.OrderId).ThenBy(f => f.DayNumber).ThenBy(f => f.MealSlot)
            .ToListAsync(ct);

        return rows.Select(f => new MealFeedbackDto(
            f.Id, f.PatientId, f.OrderId, f.DayNumber, Labels.Slot(f.MealSlot),
            FormatFeedbackRating(f.Rating), f.Comment, f.SubmittedByNurseId, f.SubmittedByNurse.FullName, f.SubmittedAtUtc)).ToList();
    }
}
