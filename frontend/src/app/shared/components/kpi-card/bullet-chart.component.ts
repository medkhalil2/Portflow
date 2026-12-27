import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

interface BulletChartConfig {
  current: number;
  target: number;
  ranges: {
    poor: number;
    fair: number;
    good: number;
  };
  unit?: string;
  reverse?: boolean; // For metrics where lower is better (e.g., turnaround time)
}

@Component({
  selector: 'app-bullet-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="w-full" role="img" [attr.aria-label]="ariaLabel()">
      <!-- Qualitative ranges -->
      <div class="relative h-2 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-700">
        <div 
          class="absolute inset-y-0 left-0 rounded-full"
          [style.width.%]="poorWidth()"
          [class]="poorClass()"
          aria-hidden="true"
        ></div>
        <div 
          class="absolute inset-y-0 left-0 rounded-full"
          [style.width.%]="fairWidth()"
          [style.left.%]="poorWidth()"
          [class]="fairClass()"
          aria-hidden="true"
        ></div>
        <div 
          class="absolute inset-y-0 left-0 rounded-full"
          [style.width.%]="goodWidth()"
          [style.left.%]="poorWidth() + fairWidth()"
          [class]="goodClass()"
          aria-hidden="true"
        ></div>

        <!-- Target marker -->
        @if (targetPosition() > 0 && targetPosition() <= 100) {
          <div 
            class="absolute top-1/2 -translate-y-1/2 w-[3px] h-5 -translate-x-[1.5px] bg-neutral-900 dark:bg-neutral-100"
            [style.left.%]="targetPosition()"
            aria-hidden="true"
            title="Target"
          ></div>
        }

        <!-- Current performance bar -->
        <div 
          class="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-primary-600 dark:bg-primary-400 shadow-sm"
          [style.width.%]="currentPosition()"
          [style.left.%]="0"
          aria-hidden="true"
        ></div>
      </div>

      <!-- Labels -->
      <div class="flex justify-between mt-2 text-caption text-neutral-500 dark:text-neutral-400">
        <span>{{ config().ranges.poor.toLocaleString() }}{{ config().unit ? ' ' + config().unit : '' }}</span>
        <span class="text-neutral-400 dark:text-neutral-500">{{ config().ranges.fair.toLocaleString() }}</span>
        <span>{{ config().ranges.good.toLocaleString() }}{{ config().unit ? ' ' + config().unit : '' }}</span>
      </div>

      <!-- Current / Target values -->
      <div class="flex justify-between mt-1.5 text-label-sm font-mono tabular-nums">
        <span class="text-primary-600 dark:text-primary-400 font-medium">
          Current: {{ config().current.toLocaleString() }}{{ config().unit ? ' ' + config().unit : '' }}
        </span>
        <span class="text-neutral-500 dark:text-neutral-400">
          Target: {{ config().target.toLocaleString() }}{{ config().unit ? ' ' + config().unit : '' }}
        </span>
      </div>
    </div>
  `,
  styles: [],
})
export class BulletChartComponent {
  config = input.required<BulletChartConfig>();

  poorWidth = computed(() => {
    const { ranges } = this.config();
    const max = ranges.good;
    return Math.min((ranges.poor / max) * 100, 100);
  });

  fairWidth = computed(() => {
    const { ranges } = this.config();
    const max = ranges.good;
    return Math.min(((ranges.fair - ranges.poor) / max) * 100, 100 - this.poorWidth());
  });

  goodWidth = computed(() => {
    return Math.max(0, 100 - this.poorWidth() - this.fairWidth());
  });

  currentPosition = computed(() => {
    const { current, ranges, reverse } = this.config();
    const max = ranges.good;
    const pos = Math.min((current / max) * 100, 100);
    return reverse ? 100 - pos : pos;
  });

  targetPosition = computed(() => {
    const { target, ranges } = this.config();
    const max = ranges.good;
    return Math.min((target / max) * 100, 100);
  });

  poorClass = computed(() => 
    this.config().reverse 
      ? 'bg-success-500/60' 
      : 'bg-danger-500/60'
  );

  fairClass = computed(() => 
    'bg-warning-500/60'
  );

  goodClass = computed(() => 
    this.config().reverse 
      ? 'bg-danger-500/60' 
      : 'bg-success-500/60'
  );

  ariaLabel = computed(() => {
    const { current, target, ranges, unit, reverse } = this.config();
    const status = reverse 
      ? current <= target ? 'Good - below target' : current <= ranges.fair ? 'Fair' : 'Poor - above target'
      : current >= target ? 'Good - meets target' : current >= ranges.fair ? 'Fair' : 'Poor - below target';
    return `Bullet chart. Current value: ${current.toLocaleString()} ${unit || ''}. Target: ${target.toLocaleString()} ${unit || ''}. Status: ${status}. Ranges: Poor up to ${ranges.poor.toLocaleString()}, Fair up to ${ranges.fair.toLocaleString()}, Good from ${ranges.good.toLocaleString()}.`;
  });
}