import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-dietitian-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Dietitian Portal" [nav]="nav" />`
})
export class DietitianShellComponent {
  nav: NavItem[] = [
    { label: 'Dashboard', path: '/dietitian/dashboard', icon: 'dashboard' },
    { label: 'Diet planning', path: '/dietitian/planning', icon: 'plan' },
    { label: 'Sensory', path: '/dietitian/sensory', icon: 'status', badge: 'sensory' },
    { label: 'Queries', path: '/dietitian/queries', icon: 'chat', badge: 'queries' },
    { label: 'History', path: '/dietitian/history', icon: 'history' },
    { label: 'Profile', path: '/dietitian/profile', icon: 'profile' }
  ];
}
