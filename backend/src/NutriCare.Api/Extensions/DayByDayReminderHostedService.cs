using NutriCare.Infrastructure.Persistence;
using NutriCare.Infrastructure.Services;

namespace NutriCare.Api.Extensions;

/// <summary>Runs every 30 minutes to send Day-by-day missing plan reminders to dietitians.</summary>
public class DayByDayReminderHostedService : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<DayByDayReminderHostedService> _log;

    public DayByDayReminderHostedService(IServiceScopeFactory scopes, ILogger<DayByDayReminderHostedService> log)
    {
        _scopes = scopes;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await SafeCheckAsync(stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(30));
        while (await timer.WaitForNextTickAsync(stoppingToken))
            await SafeCheckAsync(stoppingToken);
    }

    private async Task SafeCheckAsync(CancellationToken ct)
    {
        try
        {
            await using var scope = _scopes.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await DayByDayReminderChecker.CheckAndSendAsync(db, DateTime.UtcNow, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _log.LogWarning(ex, "Day-by-day reminder check failed.");
        }
    }
}
