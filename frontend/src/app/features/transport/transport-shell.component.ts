import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-transport-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Transport Portal" [nav]="nav" />`
})
export class TransportShellComponent {
  nav: NavItem[] = [
    { label: 'Dashboard', path: '/transport/dashboard', icon: 'dashboard' },
    { label: 'Dispatch reports', path: '/transport/dispatch', icon: 'status' },
    { label: 'Queries', path: '/transport/queries', icon: 'chat', badge: 'queries' },
    { label: 'History', path: '/transport/history', icon: 'history' },
    { label: 'Profile', path: '/transport/profile', icon: 'profile' }
  ];
}
