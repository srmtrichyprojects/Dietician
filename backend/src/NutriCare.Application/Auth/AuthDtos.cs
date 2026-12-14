namespace NutriCare.Application.Auth;

public record LoginRequest(string Email, string Password);
public record PatientLoginRequest(string Uhid, string DateOfBirth);
public record ForgotPasswordRequest(string Email);
public record VerifyOtpRequest(string Email, string Otp);
public record ResetPasswordRequest(string Email, string Otp, string NewPassword);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public record WardDto(int Id, string Name, string Department);

public record UserDto(
    int Id, string FullName, string Email, string Role, string Initials, string Designation,
    string HospitalId, string? RegistrationNo, string Phone, bool OnDuty, List<WardDto> Wards);

public record LoginResponse(string Token, DateTime ExpiresAtUtc, UserDto User);
