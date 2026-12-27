import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="animate-pulse space-y-3" [style.minHeight.px]="height()">
      @for (line of lines(); track $index) {
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded"
             [style.width.%]="line.width"
             [style.height.px]="line.height"></div>
      }
    </div>
  `,
  styles: [],
})
export class SkeletonComponent {
  height = input<number>(100);
  lineCount = input<number>(3);
  lineWidths = input<number[]>([100, 80, 60]);

  lines = computed(() => {
    const count = this.lineCount();
    const widths = this.lineWidths();
    return Array.from({ length: count }, (_, i) => ({
      width: widths[i % widths.length],
      height: 16,
    }));
  });
}

// Card skeleton
@Component({
  selector: 'app-card-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="animate-pulse card p-6">
      <div class="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/4 mb-4"></div>
      <div class="space-y-3">
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
      </div>
    </div>
  `,
  styles: [],
})
export class CardSkeletonComponent {}

// Table row skeleton
@Component({
  selector: 'app-table-row-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <tr class="animate-pulse">
      @for (col of columns(); track $index) {
        <td class="px-4 py-3">
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded" [style.width.%]="col"></div>
        </td>
      }
    </tr>
  `,
  styles: [],
})
export class TableRowSkeletonComponent {
  columns = input<number[]>([100, 80, 60, 70, 50]);
}

// Berth card skeleton
@Component({
  selector: 'app-berth-card-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="animate-pulse rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50 p-4">
      <div class="flex items-start justify-between mb-3">
        <div>
          <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded w-16 mb-1"></div>
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-gray-300 dark:bg-gray-600"></div>
          <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded w-16"></div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2 text-xs mb-3">
        @for (item of [1,2,3,4]; track item) {
          <div>
            <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded mb-1"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-16"></div>
          </div>
        }
      </div>

      <div class="pt-3 border-t border-gray-200 dark:border-gray-700">
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full mb-2"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-2/3"></div>
      </div>
    </div>
  `,
  styles: [],
})
export class BerthCardSkeletonComponent {}

// KPI card skeleton
@Component({
  selector: 'app-kpi-card-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="animate-pulse rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5">
      <div class="flex items-start justify-between">
        <div>
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-1"></div>
          <div class="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
        </div>
        <div class="w-12 h-12 rounded-xl bg-gray-200 dark:bg-gray-700"></div>
      </div>
    </div>
  `,
  styles: [],
})
export class KpiCardSkeletonComponent {}