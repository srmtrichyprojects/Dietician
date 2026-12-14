import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-nurse-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Nurse Portal" [nav]="nav" />`
})
export class NurseShellComponent {
  nav: NavItem[] = [
    { label: 'Dashboard', path: '/nurse/dashboard', icon: 'dashboard' },
    { label: 'Confirmation', path: '/nurse/confirmation', icon: 'plan' },
    { label: 'Consumption report', path: '/nurse/consumption', icon: 'status' },
    { label: 'Lab Records', path: '/nurse/lab-records', icon: 'plan' },
    { label: 'Queries', path: '/nurse/queries', icon: 'chat', badge: 'queries' },
    { label: 'History', path: '/nurse/history', icon: 'history' },
    { label: 'Profile', path: '/nurse/profile', icon: 'profile' }
  ];
}
