import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-kitchen-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Kitchen Portal" [nav]="nav" />`
})
export class KitchenShellComponent {
  nav: NavItem[] = [
    { label: 'Dashboard', path: '/kitchen/dashboard', icon: 'dashboard' },
    { label: 'Meal production', path: '/kitchen/production', icon: 'plan' },
    { label: 'Queries', path: '/kitchen/queries', icon: 'chat', badge: 'queries' },
    { label: 'Dispatch report', path: '/kitchen/dispatch', icon: 'status' },
    { label: 'Sensory', path: '/kitchen/sensory', icon: 'plan' },
    { label: 'History', path: '/kitchen/history', icon: 'history' },
    { label: 'Profile', path: '/kitchen/profile', icon: 'profile' }
  ];
}
