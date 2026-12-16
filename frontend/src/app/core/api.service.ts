import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import * as M from './models';

/** One place for every call to the .NET API. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private u = (p: string) => `${API_URL}/${p}`;

  // auth
  login(identifier: string, password: string) { return this.http.post<M.LoginResponse>(this.u('auth/login'), { identifier, password }); }
  forgotPassword(email: string) { return this.http.post(this.u('auth/forgot-password'), { email }); }
  verifyOtp(email: string, otp: string) { return this.http.post(this.u('auth/verify-otp'), { email, otp }); }
  resetPassword(email: string, otp: string, newPassword: string) { return this.http.post(this.u('auth/reset-password'), { email, otp, newPassword }); }
  changePassword(currentPassword: string, newPassword: string) { return this.http.post(this.u('auth/change-password'), { currentPassword, newPassword }); }
  me() { return this.http.get<M.User>(this.u('auth/me')); }
  setDuty(onDuty: boolean) { return this.http.put<M.User>(this.u('auth/duty'), { onDuty }); }
  logout() { return this.http.post(this.u('auth/logout'), {}); }

  // lookups & patients
  lookups() { return this.http.get<M.Lookups>(this.u('lookups')); }
  patients() { return this.http.get<M.Patient[]>(this.u('patients')); }
  patient(id: number) { return this.http.get<M.Patient>(this.u(`patients/${id}`)); }
  patientRefs() { return this.http.get<M.PatientRef[]>(this.u('patients/refs')); }
  placeOrder(req: M.PlaceOrderRequest) { return this.http.post<M.FoodStatus>(this.u('orders'), req); }
  updateOrder(orderId: number, req: M.PlaceOrderRequest) { return this.http.put<M.FoodStatus>(this.u(`orders/${orderId}`), req); }

  // workflow (dietitian / nurse)
  foods(dietType?: string | null, costCategory?: string | null) {
    const p: Record<string, string> = {};
    if (dietType) p['dietType'] = dietType;
    if (costCategory) p['costCategory'] = costCategory;
    return this.http.get<M.Food[]>(this.u('lookups/foods'), { params: p });
  }
  chart(orderId: number) { return this.http.get<M.Chart>(this.u(`workflow/orders/${orderId}/chart`)); }
  savePlan(orderId: number, items: M.PlanItemInput[], assessmentJson: string, sendToNurse = true, planningMode?: M.PlanningMode) {
    return this.http.post(this.u('workflow/plan'), { orderId, items, assessmentJson, sendToNurse, planningMode: planningMode ?? null });
  }
  setPlanningMode(orderId: number, planningMode: M.PlanningMode) {
    return this.http.post(this.u(`workflow/orders/${orderId}/planning-mode`), { planningMode });
  }
  /** send=false saves a Full-course day as a draft (nothing goes to the nurse / kitchen). */
  saveDay(orderId: number, dayNumber: number, items: M.PlanItemInput[], send = true) {
    return this.http.post(this.u(`workflow/orders/${orderId}/day`), { dayNumber, items, send });
  }
  revisePlan(orderId: number, items: M.PlanItemInput[], assessmentJson?: string) {
    return this.http.post(this.u(`workflow/orders/${orderId}/revise`), { items, assessmentJson: assessmentJson ?? null });
  }
  freeze(orderId: number) { return this.http.post(this.u(`workflow/orders/${orderId}/freeze`), {}); }
  confirm(orderId: number, accept: boolean, reason?: string) { return this.http.post(this.u('workflow/confirm'), { orderId, accept, reason: reason ?? null }); }
  ackNpo(orderId: number) { return this.http.post(this.u(`workflow/orders/${orderId}/acknowledge-npo`), {}); }
  meals() { return this.http.get<M.MealRow[]>(this.u('workflow/meals')); }
  receiveMeal(id: number) { return this.http.post(this.u(`workflow/meals/${id}/receive`), {}); }
  reportConsumption(mealId: number, response: 'Fully' | 'Partially' | 'NotConsumed', reason: string | null) {
    return this.http.post(this.u('workflow/consumption'), { mealId, response, reason });
  }
  mealFeedbacks() { return this.http.get<M.MealFeedback[]>(this.u('workflow/feedback')); }
  submitMealFeedback(mealId: number, rating: M.FeedbackRating, comment: string | null) {
    return this.http.post<M.MealFeedback>(this.u('workflow/feedback'), { mealId, rating, comment });
  }
  patientFeedback(patientId: number) { return this.http.get<M.MealFeedback[]>(this.u(`workflow/patients/${patientId}/feedback`)); }
  kitchenFeedback() { return this.http.get<M.KitchenFeedback[]>(this.u('workflow/kitchen/feedback')); }

  // kitchen / transport
  production() { return this.http.get<M.ProductionLine[]>(this.u('workflow/production')); }
  batches(kind: 'kitchen' | 'transport', from?: string, to?: string) {
    let p = new HttpParams().set('kind', kind);
    if (from) p = p.set('from', from);
    if (to) p = p.set('to', to);
    return this.http.get<M.Batch[]>(this.u('workflow/batches'), { params: p });
  }
  prepare(ids: number[]) { return this.http.post(this.u('workflow/meals/prepare'), { ids }); }
  dispatch(wardId: number, mealIds: number[]) { return this.http.post(this.u('workflow/dispatch'), { wardId, mealIds }); }
  acknowledgeDispatch(dispatchReportIds: number[]) { return this.http.post(this.u('workflow/dispatch/acknowledge'), { dispatchReportIds }); }
  deliver(mealIds: number[]) { return this.http.post(this.u('workflow/deliver'), { mealIds }); }

  // queries
  queries() { return this.http.get<M.QueryItem[]>(this.u('queries')); }
  query(id: number) { return this.http.get<M.QueryDetail>(this.u(`queries/${id}`)); }
  createQuery(body: { patientId?: number | null; wardId?: number | null; toRole: M.Role; text: string; subject: string }) { return this.http.post<M.QueryDetail>(this.u('queries'), body); }
  replyQuery(id: number, text: string) { return this.http.post<M.QueryDetail>(this.u(`queries/${id}/reply`), { text }); }
  resolveQuery(id: number) { return this.http.post<M.QueryDetail>(this.u(`queries/${id}/resolve`), {}); }

  // history
  history(search?: string, from?: string, to?: string): Observable<M.HistoryRow[]> {
    let p = new HttpParams();
    if (search) p = p.set('search', search);
    if (from) p = p.set('from', from);
    if (to) p = p.set('to', to);
    return this.http.get<M.HistoryRow[]>(this.u('history'), { params: p });
  }
  record(orderId: number) { return this.http.get<M.PatientRecord>(this.u(`history/${orderId}`)); }

  // notifications (polled)
  notifications() { return this.http.get<M.NotificationFeed>(this.u('notifications')); }
  markRead(id: number) { return this.http.post(this.u(`notifications/${id}/read`), {}); }
  markAllRead() { return this.http.post(this.u('notifications/read-all'), {}); }

  // lab tests
  labTests(patientId: number) { return this.http.get<M.LabTest[]>(this.u(`lab-tests/patient/${patientId}`)); }
  createLabTests(patientId: number, tests: M.CreateLabTestItem[]) {
    return this.http.post<M.LabTest[]>(this.u(`lab-tests/patient/${patientId}`), { tests });
  }
  nurseLabTests() { return this.http.get<M.LabTest[]>(this.u('lab-tests/ward')); }
  uploadLabReports(labTestId: number, files: File[]) {
    const fd = new FormData();
    for (const f of files) fd.append('files', f, f.name);
    return this.http.post<M.LabTest>(this.u(`lab-tests/${labTestId}/reports`), fd);
  }
  downloadLabReport(fileId: number) {
    return this.http.get(this.u(`lab-tests/reports/${fileId}/download`), { responseType: 'blob' });
  }
  downloadLabReportsZip(patientId: number) {
    return this.http.get(this.u(`doctor/patients/${patientId}/lab-reports/files.zip`), { responseType: 'blob' });
  }
  /** Nurse / Dietitian: every uploaded report of one patient as a ZIP. */
  downloadPatientLabZip(patientId: number) {
    return this.http.get(this.u(`lab-tests/patient/${patientId}/files.zip`), { responseType: 'blob' });
  }
  /** Dietitian opened the lab records: clears the red New badge. */
  markLabSeen(patientId: number) { return this.http.post<void>(this.u(`lab-tests/patient/${patientId}/seen`), {}); }
  // sensory check: dietitian observations, kitchen requests
  sensory(date?: string) { let p = new HttpParams(); if (date) p = p.set('date', date); return this.http.get<M.SensoryDay>(this.u('sensory'), { params: p }); }
  saveSensory(slotKey: string, items: { foodCode: string; foodName: string; observation: string }[]) { return this.http.post<void>(this.u('sensory/observations'), { slot: slotKey, items }); }
  requestSensory(slotKey: string) { return this.http.post<void>(this.u('sensory/request'), { slot: slotKey }); }
  // kitchen history (foods prepared per date + meal session)
  kitchenHistory(from?: string, to?: string) {
    let p = new HttpParams(); if (from) p = p.set('from', from); if (to) p = p.set('to', to);
    return this.http.get<M.KitchenHistoryRow[]>(this.u('workflow/kitchen-history'), { params: p });
  }
  // history downloads
  historyExcel(search?: string, from?: string, to?: string) {
    let p = new HttpParams(); if (search) p = p.set('search', search); if (from) p = p.set('from', from); if (to) p = p.set('to', to);
    return this.http.get(this.u('history/export.xlsx'), { params: p, responseType: 'blob' });
  }
  recordPdf(orderId: number) { return this.http.get(this.u(`history/${orderId}/record.pdf`), { responseType: 'blob' }); }

  // admin
  adminDashboard() { return this.http.get<M.AdminDashboard>(this.u('admin/dashboard')); }
  adminUsers(role?: M.Role | '', search?: string) {
    const p: Record<string, string> = {};
    if (role) p['role'] = role;
    if (search) p['search'] = search;
    return this.http.get<M.AdminUser[]>(this.u('admin/users'), { params: p });
  }
  createAdminUser(body: M.SaveAdminUserRequest) { return this.http.post<M.AdminUser>(this.u('admin/users'), body); }
  updateAdminUser(id: number, body: M.SaveAdminUserRequest) { return this.http.put<M.AdminUser>(this.u(`admin/users/${id}`), body); }
  adminDepartments() { return this.http.get<M.Department[]>(this.u('admin/departments')); }
  createAdminDepartment(name: string) { return this.http.post<M.Department>(this.u('admin/departments'), { name }); }
  adminWards() { return this.http.get<M.AdminWard[]>(this.u('admin/wards')); }
  createAdminWard(body: { name: string; departmentId: number; totalBeds: number }) { return this.http.post<M.AdminWard>(this.u('admin/wards'), body); }
  updateAdminWard(id: number, body: { name: string; departmentId: number; totalBeds: number }) { return this.http.put<M.AdminWard>(this.u(`admin/wards/${id}`), body); }
  adminBeds(wardId: number) { return this.http.get<M.AdminBed[]>(this.u(`admin/wards/${wardId}/beds`)); }
  createAdminBed(wardId: number, bedNo: string) { return this.http.post<M.AdminBed>(this.u(`admin/wards/${wardId}/beds`), { bedNo }); }
  updateAdminBed(bedId: number, bedNo: string) { return this.http.put<M.AdminBed>(this.u(`admin/beds/${bedId}`), { bedNo }); }
  adminWorkLogs(params: { search?: string; from?: string; to?: string; page?: number; pageSize?: number }) {
    const p: Record<string, string> = {};
    if (params.search) p['search'] = params.search;
    if (params.from) p['from'] = params.from;
    if (params.to) p['to'] = params.to;
    if (params.page) p['page'] = String(params.page);
    if (params.pageSize) p['pageSize'] = String(params.pageSize);
    return this.http.get<M.PagedResult<M.AuditLogItem>>(this.u('admin/work-logs'), { params: p });
  }
  adminReports(params: { search?: string; from?: string; to?: string; page?: number; pageSize?: number }) {
    const p: Record<string, string> = {};
    if (params.search) p['search'] = params.search;
    if (params.from) p['from'] = params.from;
    if (params.to) p['to'] = params.to;
    if (params.page) p['page'] = String(params.page);
    if (params.pageSize) p['pageSize'] = String(params.pageSize);
    return this.http.get<M.PagedResult<M.AdminReportRow>>(this.u('admin/reports'), { params: p });
  }
  adminReportDetail(patientId: number) { return this.http.get<M.AdminPatientReport>(this.u(`admin/reports/${patientId}`)); }
  downloadAdminLabReport(fileId: number) {
    return this.http.get(this.u(`admin/lab-reports/${fileId}/download`), { responseType: 'blob' });
  }
  adminFoodMeta() { return this.http.get<M.AdminFoodMeta>(this.u('admin/foods/meta')); }
  adminFoods(params: { search?: string; dietType?: string; costCategory?: string; active?: string; page?: number; pageSize?: number }) {
    const p: Record<string, string> = {};
    if (params.search) p['search'] = params.search;
    if (params.dietType) p['dietType'] = params.dietType;
    if (params.costCategory) p['costCategory'] = params.costCategory;
    if (params.active === 'true' || params.active === 'false') p['active'] = params.active;
    if (params.page) p['page'] = String(params.page);
    if (params.pageSize) p['pageSize'] = String(params.pageSize);
    return this.http.get<M.PagedResult<M.AdminFood>>(this.u('admin/foods'), { params: p });
  }
  createAdminFood(body: M.SaveAdminFoodRequest) { return this.http.post<M.AdminFood>(this.u('admin/foods'), body); }
  createAdminFoodsBatch(foods: M.SaveAdminFoodRequest[]) { return this.http.post<M.AdminFood[]>(this.u('admin/foods/batch'), { foods }); }
  updateAdminFood(id: number, body: M.SaveAdminFoodRequest) { return this.http.put<M.AdminFood>(this.u(`admin/foods/${id}`), body); }

  // patient portal (read-only)
  patientMe() { return this.http.get<M.PatientMe>(this.u('patient/me')); }
  patientToday() { return this.http.get<M.PatientTodayDiet>(this.u('patient/today')); }
  patientPlan() { return this.http.get<M.PatientDietPlan>(this.u('patient/plan')); }
  patientLabTests() { return this.http.get<M.PatientLabTest[]>(this.u('patient/lab-tests')); }
  downloadPatientLabReport(fileId: number) {
    return this.http.get(this.u(`patient/lab-reports/${fileId}/download`), { responseType: 'blob' });
  }
}
