namespace NutriCare.Domain.Enums;

public enum UserRole { Doctor = 1, Dietitian = 2, Nurse = 3, Kitchen = 4, Transport = 5, Admin = 6, Patient = 7 }

/// <summary>Clinical setting / patient classification recorded by the doctor.</summary>
public enum PatientType { Icu = 1, PostSurgery = 2, InPatient = 3 }

/// <summary>How multi-day diet menus are planned and checked by the dietitian.</summary>
public enum PlanningMode { FullDuration = 1, DayByDay = 2 }

/// <summary>How the patient is fed (doctor's prescription).</summary>
public enum FeedingMode { Oral = 1, Parenteral = 2, Enteral = 3, Npo = 4 }

/// <summary>Oral diet cost division.</summary>
public enum CostCategory { Free = 1, Payable = 2, Subsidized = 3 }

/// <summary>Nurse confirmation of the cost category with the patient (oral diets only).</summary>
public enum ConfirmationStatus { NotApplicable = 0, Pending = 1, Confirmed = 2, Declined = 3 }

public enum MealSlot { EarlyMorning = 1, Breakfast = 2, MidMorning = 3, Lunch = 4, EveningSnack = 5, Dinner = 6, Bedtime = 7 }

/// <summary>Kitchen -> Transport -> Ward lifecycle of one meal.</summary>
public enum MealStage { Pending = 0, Prepared = 1, Dispatched = 2, Delivered = 3, Received = 4 }

public enum ConsumptionResponse { None = 0, Fully = 1, Partially = 2, NotConsumed = 3 }

public enum QueryStatus { Pending = 1, Answered = 2 }

public enum LabTestPriority { Normal = 1, Urgent = 2, Critical = 3 }

public enum LabTestStatus { Pending = 1, Reported = 2 }

public enum FeedbackRating { Poor = 1, Fair = 2, Good = 3, VeryGood = 4, Excellent = 5 }
