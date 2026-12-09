import { Component, inject } from '@angular/core';
import { waiterNavigation } from '../layout-navigation';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-waiter-layout',
  standalone: false,
  templateUrl: './waiter-layout.component.html',
})
export class WaiterLayoutComponent {
  protected readonly navigation = waiterNavigation;
  protected readonly session = inject(SessionService);
}
