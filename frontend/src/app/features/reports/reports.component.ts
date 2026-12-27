import { Component, signal, computed, effect, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ReportsService } from './reports.service';
import { UtilizationReport, TurnaroundReport } from '@port-management/shared';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '@port-management/shared';
import { toast } from 'ngx-sonner';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="p-4 lg:p-6 space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">Reports</h1>
          <p class="text-neutral-600 dark:text-primary-200 mt-1">Operational analytics and exports</p>
        </div>
        <div class="flex gap-2">
          <button
            (click)="exportUtilization()"
            [disabled]="isExporting()"
            class="btn-secondary"
          >
            @if (isExporting()) {
              <svg class="animate-spin h-4 w-4 mr-2" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Exporting...
            } @else {
              <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export CSV
            }
          </button>
          <button (click)="refreshReports()" [disabled]="isLoading()" class="btn-ghost p-2">
            <svg class="w-5 h-5" [class.animate-spin]="isLoading()" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Date Range Filter -->
      <div class="card p-4">
        <div class="flex flex-col sm:flex-row gap-4 items-end">
          <div class="flex-1">
            <label class="label">From Date</label>
            <input type="date" [formControl]="dateFromControl" class="input" />
          </div>
          <div class="flex-1">
            <label class="label">To Date</label>
            <input type="date" [formControl]="dateToControl" class="input" />
          </div>
          <div class="flex-1">
            <label class="label">Report Type</label>
            <select [formControl]="reportTypeControl" class="input">
              <option value="utilization">Berth Utilization</option>
              <option value="turnaround">Vessel Turnaround</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="card p-5">
          <p class="text-sm text-neutral-500 dark:text-primary-200">Total Berths</p>
          <p class="text-3xl font-bold text-neutral-900 dark:text-neutral-50 mt-1">{{ summary()?.totalBerths || 0 }}</p>
        </div>
        <div class="card p-5">
          <p class="text-sm text-neutral-500 dark:text-primary-200">Occupied Berths</p>
          <p class="text-3xl font-bold text-red-600 dark:text-red-400 mt-1">{{ summary()?.occupiedBerths || 0 }}</p>
        </div>
        <div class="card p-5">
          <p class="text-sm text-neutral-500 dark:text-primary-200">Utilization</p>
          <p class="text-3xl font-bold text-primary-700 dark:text-primary-300 mt-1">{{ summary()?.utilizationPercent || 0 }}%</p>
        </div>
        <div class="card p-5">
          <p class="text-sm text-neutral-500 dark:text-primary-200">Avg Turnaround</p>
          <p class="text-3xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{{ summary()?.avgTurnaroundHours || 0 }}h</p>
        </div>
      </div>

      <!-- Report Content -->
      <div class="card overflow-hidden">
        @if (isLoading()) {
          <div class="p-8 text-center">
            <svg class="animate-spin h-8 w-8 mx-auto text-primary-700 dark:text-primary-300" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p class="mt-2 text-neutral-500 dark:text-neutral-400">Generating report...</p>
          </div>
        } @else if (reportType() === 'utilization') {
          <!-- Utilization Report -->
          <div class="overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Berth</th>
                  <th>Occupied Hours</th>
                  <th>Total Hours</th>
                  <th>Utilization %</th>
                  <th>Calls</th>
                </tr>
              </thead>
              <tbody>
                @for (row of utilizationData(); track row.berthId + row.date) {
                  <tr>
                    <td>{{ row.date }}</td>
                    <td class="font-medium">{{ row.berthCode }}</td>
                    <td>{{ row.occupiedHours }}</td>
                    <td>{{ row.totalHours }}</td>
                    <td>
                      <span class="px-2 py-1 text-xs font-medium rounded-full"
                            [class]="getUtilizationColor(row.utilizationPercent)">
                        {{ row.utilizationPercent }}%
                      </span>
                    </td>
                    <td>{{ row.callsCount }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (utilizationData().length === 0) {
            <div class="p-8 text-center text-gray-500 dark:text-gray-400">
              No utilization data for selected period
            </div>
          }

        } @else {
          <!-- Turnaround Report -->
          <div class="overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Vessel Type</th>
                  <th>Calls</th>
                  <th>Avg Turnaround (h)</th>
                  <th>Min (h)</th>
                  <th>Max (h)</th>
                </tr>
              </thead>
              <tbody>
                @for (row of turnaroundData(); track row.vesselType) {
                  <tr>
                    <td class="font-medium">{{ row.vesselType }}</td>
                    <td>{{ row.callsCount }}</td>
                    <td>{{ row.averageTurnaroundHours }}</td>
                    <td>{{ row.minTurnaroundHours }}</td>
                    <td>{{ row.maxTurnaroundHours }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (turnaroundData().length === 0) {
            <div class="p-8 text-center text-gray-500 dark:text-gray-400">
              No turnaround data for selected period
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: [],
})
export class ReportsComponent implements OnInit {
  reportsService = inject(ReportsService);
  authService = inject(AuthService);

  isLoading = signal(false);
  isExporting = signal(false);
  summary = signal<any>(null);
  utilizationData = signal<UtilizationReport[]>([]);
  turnaroundData = signal<TurnaroundReport[]>([]);

  dateFromControl = new FormControl<string>('');
  dateToControl = new FormControl<string>('');
  reportTypeControl = new FormControl<'utilization' | 'turnaround'>('utilization');

  reportType = computed(() => this.reportTypeControl.value || 'utilization');

  ngOnInit(): void {
    // Set default date range (last 30 days)
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    this.dateToControl.setValue(this.formatDateForInput(today));
    this.dateFromControl.setValue(this.formatDateForInput(thirtyDaysAgo));

    this.loadReports();
    this.loadSummary();

    // React to filter changes
    this.dateFromControl.valueChanges.subscribe(() => this.loadReports());
    this.dateToControl.valueChanges.subscribe(() => this.loadReports());
    this.reportTypeControl.valueChanges.subscribe(() => this.loadReports());
  }

  loadReports(): void {
    this.isLoading.set(true);
    const params = {
      dateFrom: this.dateFromControl.value || undefined,
      dateTo: this.dateToControl.value || undefined,
    };

    if (this.reportType() === 'utilization') {
      this.reportsService.getUtilizationReport(params).subscribe({
        next: (res) => {
          this.utilizationData.set(res.data);
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          toast.error('Failed to load utilization report');
        },
      });
    } else {
      this.reportsService.getTurnaroundReport(params).subscribe({
        next: (res) => {
          this.turnaroundData.set(res.data);
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          toast.error('Failed to load turnaround report');
        },
      });
    }
  }

  loadSummary(): void {
    this.reportsService.getSummary().subscribe({
      next: (res) => this.summary.set(res.data),
      error: () => {},
    });
  }

  async exportUtilization(): Promise<void> {
    this.isExporting.set(true);
    try {
      const params = {
        dateFrom: this.dateFromControl.value || undefined,
        dateTo: this.dateToControl.value || undefined,
      };

      const blob = await this.reportsService.exportUtilizationCsv(params).toPromise();
      if (blob) {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `berth-utilization-${params.dateFrom || 'all'}-to-${params.dateTo || 'all'}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success('Report exported successfully');
      }
    } catch {
      toast.error('Export failed');
    } finally {
      this.isExporting.set(false);
    }
  }

  refreshReports(): void {
    this.loadReports();
    this.loadSummary();
  }

  getUtilizationColor(percent: number): string {
    if (percent >= 80) return 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
    if (percent >= 50) return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300';
    return 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300';
  }

  formatDateForInput(date: Date): string {
    return date.toISOString().split('T')[0];
  }
}

import { inject } from '@angular/core';