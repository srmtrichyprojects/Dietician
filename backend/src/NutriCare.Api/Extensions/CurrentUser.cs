using System.Security.Claims;
using NutriCare.Application.Common;
using NutriCare.Domain.Enums;

namespace NutriCare.Api.Extensions;

public class CurrentUser : ICurrentUser
{
    private readonly IHttpContextAccessor _http;
    public CurrentUser(IHttpContextAccessor http) { _http = http; }

    private ClaimsPrincipal? Principal => _http.HttpContext?.User;

    public int Id => int.TryParse(Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    public int PatientId => int.TryParse(Principal?.FindFirstValue("patient_id"), out var pid) ? pid : 0;

    public UserRole Role => Enum.TryParse<UserRole>(Principal?.FindFirstValue(ClaimTypes.Role), out var r) ? r : default;
}
