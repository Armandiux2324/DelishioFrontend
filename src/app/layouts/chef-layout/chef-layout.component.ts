import { Component, inject } from '@angular/core';
import { chefNavigation } from '../layout-navigation';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-chef-layout',
  standalone: false,
  templateUrl: './chef-layout.component.html',
})
export class ChefLayoutComponent {
  protected readonly navigation = chefNavigation;
  protected readonly session = inject(SessionService);
}
