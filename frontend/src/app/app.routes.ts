import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },

  // ── public ──
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'forgot-password', canActivate: [guestGuard], loadComponent: () => import('./features/auth/forgot-password.component').then(m => m.ForgotPasswordComponent) },

  // ── Doctor portal (only the Doctor role) ──
  {
    path: 'doctor',
    canActivate: [authGuard, roleGuard('Doctor')],
    loadComponent: () => import('./features/doctor/doctor-shell.component').then(m => m.DoctorShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/doctor/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'patients', loadComponent: () => import('./features/doctor/patient-lookup.component').then(m => m.PatientLookupComponent) },
      { path: 'patients/:id', loadComponent: () => import('./features/doctor/patient-detail.component').then(m => m.PatientDetailComponent) },
      { path: 'queries', data: { role: 'Doctor', base: '/doctor' }, loadComponent: () => import('./features/doctor/queries.component').then(m => m.QueriesComponent) },
      { path: 'queries/:id', data: { role: 'Doctor', base: '/doctor' }, loadComponent: () => import('./features/doctor/query-chat.component').then(m => m.QueryChatComponent) },
      { path: 'history', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'history/:orderId', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Dietitian portal ──
  {
    path: 'dietitian',
    canActivate: [authGuard, roleGuard('Dietitian')],
    loadComponent: () => import('./features/dietitian/dietitian-shell.component').then(m => m.DietitianShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/dietitian/dashboard.component').then(m => m.DietitianDashboardComponent) },
      { path: 'planning', loadComponent: () => import('./features/dietitian/diet-planning.component').then(m => m.DietPlanningComponent) },
      { path: 'sensory', loadComponent: () => import('./features/sensory/sensory.component').then(m => m.SensoryComponent) },
      { path: 'queries', data: { role: 'Dietitian', base: '/dietitian' }, loadComponent: () => import('./features/doctor/queries.component').then(m => m.QueriesComponent) },
      { path: 'queries/:id', data: { role: 'Dietitian', base: '/dietitian' }, loadComponent: () => import('./features/doctor/query-chat.component').then(m => m.QueryChatComponent) },
      { path: 'history', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'history/:orderId', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Nurse portal ──
  {
    path: 'nurse',
    canActivate: [authGuard, roleGuard('Nurse')],
    loadComponent: () => import('./features/nurse/nurse-shell.component').then(m => m.NurseShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/nurse/nurse-dashboard.component').then(m => m.NurseDashboardComponent) },
      { path: 'confirmation', loadComponent: () => import('./features/nurse/confirmation.component').then(m => m.ConfirmationComponent) },
      { path: 'consumption', loadComponent: () => import('./features/nurse/consumption.component').then(m => m.ConsumptionComponent) },
      { path: 'lab-records', loadComponent: () => import('./features/nurse/lab-records.component').then(m => m.LabRecordsComponent) },
      { path: 'queries', data: { role: 'Nurse', base: '/nurse' }, loadComponent: () => import('./features/doctor/queries.component').then(m => m.QueriesComponent) },
      { path: 'queries/:id', data: { role: 'Nurse', base: '/nurse' }, loadComponent: () => import('./features/doctor/query-chat.component').then(m => m.QueryChatComponent) },
      { path: 'history', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'history/:orderId', loadComponent: () => import('./features/doctor/history.component').then(m => m.HistoryComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Kitchen portal ──
  {
    path: 'kitchen',
    canActivate: [authGuard, roleGuard('Kitchen')],
    loadComponent: () => import('./features/kitchen/kitchen-shell.component').then(m => m.KitchenShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/kitchen/kitchen-dashboard.component').then(m => m.KitchenDashboardComponent) },
      { path: 'production', loadComponent: () => import('./features/kitchen/production.component').then(m => m.ProductionComponent) },
      { path: 'dispatch', loadComponent: () => import('./features/kitchen/dispatch.component').then(m => m.DispatchComponent) },
      { path: 'sensory', loadComponent: () => import('./features/sensory/sensory.component').then(m => m.SensoryComponent) },
      { path: 'queries', data: { role: 'Kitchen', base: '/kitchen' }, loadComponent: () => import('./features/doctor/queries.component').then(m => m.QueriesComponent) },
      { path: 'queries/:id', data: { role: 'Kitchen', base: '/kitchen' }, loadComponent: () => import('./features/doctor/query-chat.component').then(m => m.QueryChatComponent) },
      { path: 'history', loadComponent: () => import('./features/kitchen/kitchen-history.component').then(m => m.KitchenHistoryComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Transport portal ──
  {
    path: 'transport',
    canActivate: [authGuard, roleGuard('Transport')],
    loadComponent: () => import('./features/transport/transport-shell.component').then(m => m.TransportShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/transport/transport-dashboard.component').then(m => m.TransportDashboardComponent) },
      { path: 'dispatch', loadComponent: () => import('./features/transport/dispatch-reports.component').then(m => m.DispatchReportsComponent) },
      { path: 'queries', data: { role: 'Transport', base: '/transport' }, loadComponent: () => import('./features/doctor/queries.component').then(m => m.QueriesComponent) },
      { path: 'queries/:id', data: { role: 'Transport', base: '/transport' }, loadComponent: () => import('./features/doctor/query-chat.component').then(m => m.QueryChatComponent) },
      { path: 'history', data: { kind: 'transport' }, loadComponent: () => import('./features/logistics/batch-history.component').then(m => m.BatchHistoryComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Admin portal ──
  {
    path: 'admin',
    canActivate: [authGuard, roleGuard('Admin')],
    loadComponent: () => import('./features/admin/admin-shell.component').then(m => m.AdminShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/admin/admin-dashboard.component').then(m => m.AdminDashboardComponent) },
      { path: 'users', loadComponent: () => import('./features/admin/admin-users.component').then(m => m.AdminUsersComponent) },
      { path: 'resources', loadComponent: () => import('./features/admin/admin-resources.component').then(m => m.AdminResourcesComponent) },
      { path: 'foods', loadComponent: () => import('./features/admin/admin-foods.component').then(m => m.AdminFoodsComponent) },
      { path: 'work-logs', loadComponent: () => import('./features/admin/admin-work-logs.component').then(m => m.AdminWorkLogsComponent) },
      { path: 'reports', loadComponent: () => import('./features/admin/admin-reports.component').then(m => m.AdminReportsComponent) },
      { path: 'reports/:patientId', loadComponent: () => import('./features/admin/admin-report-detail.component').then(m => m.AdminReportDetailComponent) },
      { path: 'profile', loadComponent: () => import('./features/doctor/profile.component').then(m => m.ProfileComponent) }
    ]
  },

  // ── Patient portal (read-only) ──
  {
    path: 'patient',
    canActivate: [authGuard, roleGuard('Patient')],
    loadComponent: () => import('./features/patient/patient-shell.component').then(m => m.PatientShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'my-diet' },
      { path: 'my-diet', loadComponent: () => import('./features/patient/patient-my-diet.component').then(m => m.PatientMyDietComponent) },
      { path: 'diet-plan', loadComponent: () => import('./features/patient/patient-diet-plan.component').then(m => m.PatientDietPlanComponent) },
      { path: 'lab-records', loadComponent: () => import('./features/patient/patient-lab-records.component').then(m => m.PatientLabRecordsComponent) }
    ]
  },

  // ── fallback ──
  { path: 'soon', canActivate: [authGuard], loadComponent: () => import('./features/auth/coming-soon.component').then(m => m.ComingSoonComponent) },
  { path: 'forbidden', canActivate: [authGuard], loadComponent: () => import('./features/auth/forbidden.component').then(m => m.ForbiddenComponent) },
  { path: '**', redirectTo: 'login' }
];
