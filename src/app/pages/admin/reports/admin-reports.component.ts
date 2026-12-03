import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { adminReportKinds } from '../../../services/admin-reports.models';
import { SessionService } from '../../../services/session.service';
import { adminReportDefinitions } from './admin-report-definitions';

@Component({
  selector: 'app-admin-reports',
  standalone: false,
  templateUrl: './admin-reports.component.html',
  styleUrl: './admin-reports.component.scss',
})
export class AdminReportsComponent {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly english = this.session.user?.locale === 'en';
  protected readonly reports = [
    { path: 'payment-transactions', title: ['Transacciones por tipo de pago', 'Transactions by payment type'] },
    { path: 'orders', title: ['Reporte de órdenes', 'Orders report'] },
    { path: 'tax-associations', title: ['Asociación de impuestos', 'Tax associations'] },
    { path: 'sales-summary', title: ['Resumen de ventas', 'Sales summary'] },
    { path: 'products', title: ['Reporte de productos', 'Products report'] },
    { path: 'courtesies', title: ['Cortesías', 'Complimentary orders'] },
    ...adminReportKinds.map(kind => ({ path: kind, title: adminReportDefinitions[kind].title })),
  ];

  protected currentTitle(): string {
    const path = this.router.url.split(/[?#]/)[0];
    const report = this.reports.find(report => '/admin/reports/' + report.path === path);

    return report?.title[this.english ? 1 : 0]
      ?? (this.english ? 'Choose a report' : 'Selecciona un reporte');
  }
}
