export type Role = 'Doctor' | 'Dietitian' | 'Nurse' | 'Kitchen' | 'Transport' | 'Admin' | 'Patient';
export type PatientType = 'Icu' | 'PostSurgery' | 'InPatient';
export type PlanningMode = 'FullDuration' | 'DayByDay';
export type FeedingMode = 'Oral' | 'Parenteral' | 'Enteral' | 'Npo';
export type CostCategory = 'Free' | 'Payable' | 'Subsidized';

export interface Ward { id: number; name: string; department: string; }

export interface User {
  id: number; fullName: string; email: string; role: Role; initials: string; designation: string;
  hospitalId: string; registrationNo: string | null; phone: string; onDuty: boolean; wards: Ward[];
}
export interface LoginResponse { token: string; expiresAtUtc: string; user: User; }

export interface MealStatus {
  day: number; slot: string; food: string; stage: string; delivered: boolean; response: string | null; reason: string | null;
  /** when the meal was sent to the kitchen / when its serving time starts (the dietitian can edit it until then) */
  sentToKitchenAtUtc?: string | null; lockedAtUtc?: string | null;
}
export interface FoodStatus {
  orderId: number; patientType: PatientType; planningMode: PlanningMode; currentVersion: number; mode: FeedingMode; modeLabel: string; summary: string; division: CostCategory | null;
  dietName: string | null; subType: string | null; days: number; currentDay: number | null; pendingPlanDay: number | null; status: string; chartPrescribed: boolean; chartStarted: boolean;
  confirmation: 'NotApplicable' | 'Pending' | 'Confirmed' | 'Declined'; frozen: boolean; npoAcknowledged: boolean;
  declinedQueryId: number | null; clinicalNotes: string; foodAllergy?: string; drugAllergy?: string; remarks: string; assignedDietitianId: number | null; assignedDietitianName: string | null;
  slots: string[]; meals: MealStatus[];
}
export interface Patient {
  id: number; uhid: string; ipNo: string; name: string; age: number; sex: string; wardId: number; ward: string;
  department: string; bed: string; condition: string; admittedOn: string; prescribed: boolean; order: FoodStatus | null;
}
export interface PatientRef {
  id: number; uhid: string; name: string; ipNo: string; wardId: number; ward: string; department: string;
  doctorName?: string | null; dietitianName?: string | null; nurseName?: string | null;
}

export interface Lookups {
  wards: Ward[]; departments: string[]; diets: Record<CostCategory, string[]>;
  dietitians: { id: number; name: string }[]; slots: string[];
}

export interface PlaceOrderRequest {
  patientId: number; patientType: PatientType; clinicalNotes: string; foodAllergy?: string; drugAllergy?: string; mode: FeedingMode; division: CostCategory | null; dietName: string | null;
  subType: string | null; days: number; assignedDietitianId: number | null; remarks: string;
}

/** One chat thread (per patient + pair of roles; Transport ward queries have no patient: uhid is empty and patientName is the ward). */
export interface QueryItem {
  id: number; code: string; patientId: number | null; uhid: string; patientName: string; ipNo: string; department: string; ward: string;
  text: string; lastFromName: string; fromRole: Role; toRole: Role; peerRole: Role;
  fromPersonName: string; toPersonName: string;
  status: 'Pending' | 'Resolved';
  awaitingMe: boolean; lastAtUtc: string; messages: number;
  resolvedByName?: string | null; resolvedAtUtc?: string | null;
  subject?: string | null; canResolve?: boolean;
}
export interface QueryMessage { id: number; senderName: string; senderRole: Role; text: string; sentAtUtc: string; mine: boolean; }
export interface QueryDetail { query: QueryItem; messages: QueryMessage[]; }

export interface HistoryRow {
  orderId: number; date: string; uhid: string; ipNo: string; name: string; department: string; ward: string;
  bed: string; condition: string; dietType: string; patientId: number;
}
export interface PatientRecord {
  orderId: number; name: string; uhid: string; ipNo: string; department: string; ward: string; bed: string;
  condition: string; age: number; sex: string; date: string; mode: string; prescription: string; days: number;
  currentDay: number | null; doctorName: string | null; clinicalNotes: string; remarks: string; chartPrescribed: boolean;
  plan: { dayNumber: number; slot: string; food: string }[]; confirmationText: string;
  consumption: { day: number; slot: string; food: string; delivered: boolean; response: string | null; reason: string | null }[];
  labReports: LabTest[];
}

export interface AppNotification { id: number; title: string; body: string; kind: string; refId: number | null; isRead: boolean; createdAtUtc: string; }
export interface NotificationFeed { unread: number; pendingQueries: number; items: AppNotification[]; }

export interface FoodSubItem { itemName: string; quantity: number; unit: string; sortOrder: number; }
export interface Food {
  id: number; code: string; name: string; price: number; costCategory: string;
  caloriesPerUnit: number; itemsSummary: string; items: FoodSubItem[]; dietTypes?: string[];
}

export interface ChartItem {
  dayNumber: number; slot: string; foodItemId: number | null; foodCode: string | null; foodName: string;
  itemsSummary?: string; costCategory?: string; price?: number;
  quantity: number; unit: string; calories: number; instruction: string; isRevised?: boolean;
}
export interface Chart {
  orderId: number; patientId: number; patient: string; uhid: string; ipNo: string; age: number; sex: string; ward: string; bed: string;
  condition: string; patientType: string; planningMode: PlanningMode; currentVersion: number; mode: FeedingMode; modeLabel: string; summary: string; division: CostCategory | null; dietName: string | null;
  subType: string | null; days: number; startDate: string; doctorName: string | null; dietitianName: string | null; clinicalNotes: string; remarks: string;
  chartPrescribed: boolean; confirmation: 'NotApplicable' | 'Pending' | 'Confirmed' | 'Declined'; frozen: boolean; npoAcknowledged: boolean;
  declinedQueryId: number | null; assessmentJson: string; items: ChartItem[];
}
export interface PlanItemInput { dayNumber: number; slot: string; foodItemId: number | null; foodName: string; quantity: number; unit: string; calories: number; instruction: string; }

/** The dietitian's nutritional assessment, stored as JSON on the order. */
export interface Assessment {
  height: string; weight: string; bmiText: string; ibwText: string;
  diagnosis: string; history: string[]; historyRemarks: string; onMedication: string;
  giSymptoms: string[]; functional: string; functionalNotes: string;
  foodPref: string; allergy: string; drugAllergy: string; appetite: string; appetiteChange: string;
  fluidRestriction: string; fluidLimit: string; npoRemarks: string; notes: string; sigName: string; chartDate: string;
}

export interface MealRow {
  id: number; orderId: number; patientId: number; patient: string; uhid: string; ward: string; bed: string; day: number; slot: string;
  food: string; foodIds: string; stage: 'Pending' | 'Prepared' | 'Dispatched' | 'Delivered' | 'Received'; response: string | null; reason: string | null;
  dispatchReportId: number | null; ipNo: string; condition: string; deliveredAtUtc: string | null; receivedAtUtc: string | null; reportedAtUtc: string | null; isRevised?: boolean;
}

export type FeedbackRating = 'Poor' | 'Fair' | 'Good' | 'Very Good' | 'Excellent';
export interface MealFeedback {
  id: number; patientId: number; orderId: number; dayNumber: number; mealSlot: string;
  rating: FeedbackRating; comment: string | null; submittedByNurseId: number;
  submittedByNurseName: string; submittedAtUtc: string;
}
export interface KitchenFeedback {
  date: string; dayNumber: number; mealSlot: string; ward: string; department: string;
  rating: FeedbackRating; comment: string | null; submittedAtUtc: string;
}

export interface ProductionLine {
  mealId: number; orderId: number; patientId: number; slot: string; ward: string; wardId: number; department: string;
  stage: 'Pending' | 'Prepared' | 'Dispatched' | 'Delivered' | 'Received'; foodCode: string; foodName: string; quantity: number; unit: string;
  instruction: string; preparedAtUtc: string | null; dispatchedAtUtc: string | null; deliveredAtUtc: string | null; receivedAtUtc: string | null; receivedBy: string | null;
  dispatchReportId: number | null; dispatchAcknowledged: boolean; acknowledgedByName: string | null; acknowledgedAtUtc: string | null; isRevised?: boolean; itemRevised?: boolean;
}
export interface KitchenHistoryFood { foodCode: string; foodName: string; quantity: number; unit: string; instruction: string; }
export interface SensoryFood { sNo: number; foodCode: string; foodName: string; observation: string; }
export interface SensoryMeal { slotKey: string; slot: string; requested: boolean; requestedAtUtc: string | null; foods: SensoryFood[]; }
export interface SensoryDay { date: string; editable: boolean; observedBy: string | null; meals: SensoryMeal[]; }
export interface KitchenHistoryRow { date: string; slot: string; sentToTransportAtUtc: string | null; acknowledgedAtUtc: string | null; acknowledgedByName: string | null; foods: KitchenHistoryFood[]; }
export interface BatchWard { department: string; ward: string; patients: number; deliveredAtUtc: string | null; receivedAtUtc: string | null; receivedBy: string | null; }
export interface Batch { date: string; slot: string; patients: number; preparedAtUtc: string | null; dispatchedAtUtc: string | null; wards: BatchWard[]; }

export type LabTestPriority = 'Low' | 'High';
export type LabTestStatus = 'Pending' | 'Reported';
export interface LabTestReportFile { id: number; fileName: string; contentType: string; sizeBytes: number; uploadedAtUtc: string; }
export interface LabTest {
  id: number; patientId: number; patientName: string; uhid: string; ipNo: string;
  testName: string; instruction: string | null;
  priority: LabTestPriority; orderNo: number; isMandatory: boolean; sortOrder: number; status: LabTestStatus;
  requestedByDoctorName: string; requestedAtUtc: string; reportedAtUtc: string | null;
  reportFiles: LabTestReportFile[];
  /** readable unique order number, e.g. ORD-161226-20243-01 */
  orderCode: string;
  /** dietitian only: reported test not opened yet (red "New" badge) */
  isNew?: boolean;
}
export interface CreateLabTestItem { testName: string; instruction: string | null; priority: LabTestPriority; isMandatory: boolean; sortOrder: number; }

export interface AdminRoleCount { role: Role; count: number; }
export interface AuditLogItem {
  id: number; timestampUtc: string; userId: number | null; userName: string;
  staffId: string; role: string; action: string; details: string;
  patientId: number | null; patientUhid: string | null; patientName: string | null;
}
export interface AdminDashboard {
  totalUsers: number; departmentsCount: number;
  usersByRole: AdminRoleCount[]; recentLogs: AuditLogItem[];
}
export interface AdminUser {
  id: number; staffId: string; fullName: string; email: string; role: Role;
  department: string; designation: string; phone: string;
  onDuty: boolean; isActive: boolean; wards: Ward[];
}
export interface SaveAdminUserRequest {
  staffId: string; fullName: string; email: string; role: Role;
  department: string; designation: string; phone: string;
  password: string | null; wardIds: number[];
}
export interface Department { id: number; name: string; }
export interface AdminWard {
  id: number; name: string; departmentId: number; department: string;
  totalBeds: number; occupiedBeds: number; vacantBeds: number;
}
export interface AdminBed {
  id: number; wardId: number; bedNo: string; status: 'Occupied' | 'Vacant';
  patientId: number | null; patientName: string | null; patientUhid: string | null;
}
export interface PagedResult<T> { items: T[]; total: number; page: number; pageSize: number; }
export interface AdminReportRow {
  patientId: number; uhid: string; ipNo: string; name: string;
  department: string; ward: string; bed: string; doctorName: string;
  dietType: string; status: string; admittedOn: string;
}
export interface AdminReportTimelineItem { step: string; status: string; detail: string; }
export interface AdminReportMealItem {
  dayNumber: number; slot: string; foodCode: string | null; foodName: string;
  quantity: number; unit: string; calories: number; instruction: string;
}
export interface AdminReportMealLog {
  day: number; slot: string; food: string; stage: string;
  response: string | null; reason: string | null; receivedBy: string | null;
}
export interface AdminReportQueriesSummary { total: number; pending: number; resolved: number; }
export interface AdminPatientReport {
  patientId: number; name: string; uhid: string; ipNo: string; age: number; sex: string;
  department: string; ward: string; bed: string; admittedOn: string; condition: string;
  doctorName: string | null; dietitianName: string | null; mode: string | null; summary: string | null;
  days: number | null; startDate: string | null; clinicalNotes: string; remarks: string;
  planItems: AdminReportMealItem[];
  timeline: AdminReportTimelineItem[];
  totalMeals: number; deliveredMeals: number; receivedMeals: number;
  fullyConsumed: number; partiallyConsumed: number; notConsumed: number;
  meals: AdminReportMealLog[];
  labTests: LabTest[];
  queries: AdminReportQueriesSummary;
}
export interface AdminFood {
  id: number; code: string; name: string; caloriesPerUnit: number; costCategory: CostCategory;
  price: number; itemsSummary: string; items: FoodSubItem[]; dietTypes: string[];
  isActive: boolean; createdAtUtc: string; updatedAtUtc: string;
}
export interface SaveAdminFoodRequest {
  name: string; caloriesPerUnit: number; costCategory: CostCategory; price: number | null;
  dietTypes: string[]; items: FoodSubItem[]; isActive: boolean; isCombo?: boolean;
}
export interface AdminFoodMeta { dietTypes: string[]; }

export interface PatientMe {
  id: number; name: string; uhid: string; dateOfBirth: string; age: number; sex: string;
  hasPlan: boolean; patientType: string | null; dietType: string | null; days: number | null;
  startDate: string | null; endDate: string | null; currentDay: number | null; currentVersion: number | null;
}
export interface PatientFoodEntry { foodName: string; servings: number; unit: string; calories: number; }
export interface PatientMealSlot {
  slot: string; state: 'Planned' | 'Dispatched' | 'Delivered' | 'Consumed'; slotCalories: number; items: PatientFoodEntry[];
  consumptionStatus: string; reportedAtUtc: string | null;
}
export interface PatientTodayDiet {
  today: string; currentDay: number | null; totalDays: number | null; patientType: string | null;
  dietType: string | null; hasPlanForToday: boolean; totalCalories: number; slots: PatientMealSlot[];
}
export interface PatientPlanDay { dayNumber: number; date: string; totalCalories: number; slots: PatientMealSlot[]; }
export interface PatientDietPlan {
  hasPlan: boolean; patientType: string | null; dietType: string | null; days: number;
  startDate: string | null; endDate: string | null; currentVersion: number; currentDay: number | null;
  dayPlans: PatientPlanDay[];
}
export interface PatientLabFile { id: number; fileName: string; contentType: string; sizeBytes: number; uploadedAtUtc: string; }
export interface PatientLabTest {
  id: number; testName: string; requestedAtUtc: string; status: 'Pending' | 'Reported';
  reportedAtUtc: string | null; reportFiles: PatientLabFile[];
}
