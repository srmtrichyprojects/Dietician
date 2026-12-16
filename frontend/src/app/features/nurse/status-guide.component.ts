import { Component } from '@angular/core';
import { GuideItem, StatusGuideBarComponent } from '../../shared/status-guide-bar.component';

@Component({
  selector: 'app-status-guide',
  imports: [StatusGuideBarComponent],
  template: `<app-status-guide-bar [items]="items" />`
})
export class StatusGuideComponent {
  items: GuideItem[] = [
    { label: 'Pending', text: 'Chart received - confirm with the patient', color: 'text-amber-700' },
    { label: 'Yet to acknowledge', text: 'NPO review - acknowledge the instruction', color: 'text-amber-700' },
    { label: 'Freezed', text: 'Chart frozen and sent to the kitchen', color: 'text-emerald-700' },
    { label: 'Queried', text: 'Patient declined - query sent to the dietitian', color: 'text-red-700' }
  ];
}
