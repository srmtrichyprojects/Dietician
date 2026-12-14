import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-doctor-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Doctor Portal" [nav]="nav" />`
})
export class DoctorShellComponent {
  nav: NavItem[] = [
    { label: 'Dashboard', path: '/doctor/dashboard', icon: 'dashboard' },
    { label: 'Patient lookup', path: '/doctor/patients', icon: 'patients' },
    { label: 'Queries', path: '/doctor/queries', icon: 'chat', badge: 'queries' },
    { label: 'History', path: '/doctor/history', icon: 'history' },
    { label: 'Profile', path: '/doctor/profile', icon: 'profile' }
  ];
}
