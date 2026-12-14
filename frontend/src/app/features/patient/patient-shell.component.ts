import { Component } from '@angular/core';
import { NavItem, PortalShellComponent } from '../../shared/portal-shell.component';

@Component({
  selector: 'app-patient-shell',
  imports: [PortalShellComponent],
  template: `<app-portal-shell portalName="Patient Portal" [nav]="nav" [headerClickable]="false" [mobileBottomNav]="true" />`
})
export class PatientShellComponent {
  nav: NavItem[] = [
    { label: 'My Diet', path: '/patient/my-diet', icon: 'foods' },
    { label: 'Diet Plan', path: '/patient/diet-plan', icon: 'plan' },
    { label: 'Lab Records', path: '/patient/lab-records', icon: 'lab' }
  ];
}
