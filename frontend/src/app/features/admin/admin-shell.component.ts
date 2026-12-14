import { Component } from '@angular/core';
import { PortalShellComponent, NavItem } from '../../shared/portal-shell.component';

const NAV: NavItem[] = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: 'dashboard' },
  { label: 'Users', path: '/admin/users', icon: 'patients' },
  { label: 'Resources', path: '/admin/resources', icon: 'plan' },
  { label: 'Foods', path: '/admin/foods', icon: 'foods' },
  { label: 'Work Logs', path: '/admin/work-logs', icon: 'history' },
  { label: 'Reports', path: '/admin/reports', icon: 'status' },
  { label: 'Profile', path: '/admin/profile', icon: 'profile' }
];

@Component({
  selector: 'app-admin-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Admin Portal" [nav]="nav" [showNotifications]="true" />`
})
export class AdminShellComponent {
  readonly nav = NAV;
}
