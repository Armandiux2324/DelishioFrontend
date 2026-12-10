import { GuidedTourComponent } from './guided-tour/guided-tour.component';
import { StripeConnectComponent } from './stripe-connect/stripe-connect.component';
import { CustomerQrComponent } from './customer-qr/customer-qr.component';
import { CustomerQrScannerComponent } from './customer-qr/customer-qr-scanner.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import {
  LucideDynamicIcon,
  provideLucideIcons,
  LucideBuilding2,
  LucideLayoutDashboard,
  LucideUtensils,
  LucidePercent,
  LucidePackage,
  LucideChefHat,
  LucideUsers,
  LucideTag,
  LucideChartNoAxesCombined,
  LucideSettings,
  LucideReceiptText,
  LucideQrCode,
  LucideGift,
  LucideMenu,
  LucideX,
  LucideClock3,
  LucideLoaderCircle,
  LucideCircleAlert,
  LucideSearch,
  LucideLogOut,
  LucideUserRound,
  LucideEye,
  LucideEyeOff,
  LucidePencil,
  LucideTrash2,
} from '@lucide/angular';
import { FormFeedbackComponent } from './forms/form-feedback.component';
import { AppShellComponent } from './app-shell/app-shell.component';
import { ButtonDirective } from './button/button.directive';
import { DialogComponent } from './dialog/dialog.component';
import { FeedbackComponent } from './feedback/feedback.component';
import { NavigationComponent } from './navigation/navigation.component';
import { PageHeadingComponent } from './page-heading/page-heading.component';
import { PanelComponent } from './panel/panel.component';
import { SessionHeaderComponent } from './session-header/session-header.component';

const components = [
  GuidedTourComponent,
  StripeConnectComponent,
  CustomerQrComponent,
  CustomerQrScannerComponent,
  AppShellComponent,
  ButtonDirective,
  DialogComponent,
  FeedbackComponent,
  NavigationComponent,
  PageHeadingComponent,
  PanelComponent,
  SessionHeaderComponent,
  FormFeedbackComponent,
];

@NgModule({
  declarations: components,
  imports: [CommonModule, RouterModule, LucideDynamicIcon],
  providers: [
    provideLucideIcons(
      LucideQrCode,
      LucideBuilding2,
      LucideLayoutDashboard,
      LucideUtensils,
      LucidePercent,
      LucidePackage,
      LucideChefHat,
      LucideUsers,
      LucideTag,
      LucideChartNoAxesCombined,
      LucideSettings,
      LucideReceiptText,
      LucideGift,
      LucideMenu,
      LucideX,
      LucideClock3,
      LucideLoaderCircle,
      LucideCircleAlert,
      LucideSearch,
      LucideLogOut,
      LucideUserRound,
      LucideEye,
      LucideEyeOff,
      LucidePencil,
      LucideTrash2,
    ),
  ],
  exports: [...components, LucideDynamicIcon],
})
export class SharedModule {}
