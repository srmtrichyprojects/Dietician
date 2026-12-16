using Microsoft.Extensions.DependencyInjection;
using NutriCare.Application.Admin;
using NutriCare.Application.Auth;
using NutriCare.Application.Common;
using NutriCare.Application.History;
using NutriCare.Application.LabTests;
using NutriCare.Application.Lookups;
using NutriCare.Application.Notifications;
using NutriCare.Application.Patients;
using NutriCare.Application.Queries;
using NutriCare.Application.Workflow;

namespace NutriCare.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IPatientService, PatientService>();
        services.AddScoped<IPatientPortalService, PatientPortalService>();
        services.AddScoped<ILookupService, LookupService>();
        services.AddScoped<IQueryService, QueryService>();
        services.AddScoped<IHistoryService, HistoryService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<IWorkflowService, WorkflowService>();
        services.AddScoped<ILabTestService, LabTestService>();
        services.AddScoped<NutriCare.Application.Sensory.ISensoryService, NutriCare.Application.Sensory.SensoryService>();
        services.AddScoped<IAuditLogger, AuditLogger>();
        services.AddScoped<IAdminService, AdminService>();
        return services;
    }
}
