import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BulletChartComponent } from './bullet-chart.component';

type KpiColor = 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral';
type KpiIcon = 
  | 'chart-bar' 
  | 'ship' 
  | 'anchor' 
  | 'clock' 
  | 'calendar' 
  | 'users' 
  | 'cog' 
  | 'dollar'
  | 'gauge'
  | 'activity'
  | 'trending-up'
  | 'trending-down'
  | 'alert-triangle'
  | 'check-circle'
  | 'x-circle';

interface KpiCardConfig {
  label: string;
  value: number | string;
  suffix?: string;
  icon?: KpiIcon;
  color?: KpiColor;
  subValue?: number | string;
  subLabel?: string;
  trend?: string;
  trendUp?: boolean;
  isPrimary?: boolean;
  showBulletChart?: boolean;
  bulletConfig?: BulletChartConfig;
}

interface BulletChartConfig {
  current: number;
  target: number;
  ranges: {
    poor: number;
    fair: number;
    good: number;
  };
  unit?: string;
  reverse?: boolean;
}

const ICONS: Record<KpiIcon, string> = {
  'chart-bar': 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  'ship': 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  'anchor': 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  'clock': 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  'calendar': 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  'users': 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  'cog': 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
  'dollar': 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  'gauge': 'M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z',
  'activity': 'M22 12h-4l-3 9L9 3l-3 9H2',
  'trending-up': 'M23 6l-7 7m7-7v10M23 6H16',
  'trending-down': 'M17 18l7-7m-7 7V11M17 18H24',
  'alert-triangle': 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  'check-circle': 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  'x-circle': 'M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m-2-2l-2 2',
};

const COLOR_CLASSES: Record<KpiColor, { bg: string; text: string; border: string; iconBg: string; iconText: string }> = {
  primary: {
    bg: 'bg-primary-50 dark:bg-primary-900/20',
    text: 'text-primary-900 dark:text-primary-100',
    border: 'border-primary-200 dark:border-primary-800',
    iconBg: 'bg-primary-100 dark:bg-primary-900/40',
    iconText: 'text-primary-600 dark:text-primary-400',
  },
  accent: {
    bg: 'bg-accent-50 dark:bg-accent-900/20',
    text: 'text-accent-900 dark:text-accent-100',
    border: 'border-accent-200 dark:border-accent-800',
    iconBg: 'bg-accent-100 dark:bg-accent-900/40',
    iconText: 'text-accent-600 dark:text-accent-400',
  },
  success: {
    bg: 'bg-success-50 dark:bg-success-900/20',
    text: 'text-success-900 dark:text-success-100',
    border: 'border-success-200 dark:border-success-800',
    iconBg: 'bg-success-100 dark:bg-success-900/40',
    iconText: 'text-success-600 dark:text-success-400',
  },
  warning: {
    bg: 'bg-warning-50 dark:bg-warning-900/20',
    text: 'text-warning-900 dark:text-warning-100',
    border: 'border-warning-200 dark:border-warning-800',
    iconBg: 'bg-warning-100 dark:bg-warning-900/40',
    iconText: 'text-warning-600 dark:text-warning-400',
  },
  danger: {
    bg: 'bg-danger-50 dark:bg-danger-900/20',
    text: 'text-danger-900 dark:text-danger-100',
    border: 'border-danger-200 dark:border-danger-800',
    iconBg: 'bg-danger-100 dark:bg-danger-900/40',
    iconText: 'text-danger-600 dark:text-danger-400',
  },
  neutral: {
    bg: 'bg-neutral-50 dark:bg-neutral-800/50',
    text: 'text-neutral-900 dark:text-neutral-100',
    border: 'border-neutral-200 dark:border-neutral-700',
    iconBg: 'bg-neutral-100 dark:bg-neutral-800',
    iconText: 'text-neutral-600 dark:text-neutral-400',
  },
};

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [CommonModule, BulletChartComponent],
  template: `
    <article 
      class="kpi-card-hover rounded-xl border transition-all duration-200"
      [class]="cardClasses()"
      [attr.data-testid]="testId()"
    >
      <div class="flex items-start justify-between p-5">
        <div class="min-w-0 flex-1">
          <p class="text-label font-medium text-neutral-500 dark:text-neutral-400 truncate">{{ label() }}</p>
          
          <div class="flex items-baseline gap-1.5 mt-1.5">
            <span class="data-value-lg font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">{{ formattedValue() }}</span>
            @if (suffix()) {
              <span class="text-body text-neutral-500 dark:text-neutral-400 font-medium">{{ suffix() }}</span>
            }
          </div>

          <!-- A card may supply a subLabel on its own ("pending allocation") with
               no accompanying number. Requiring subValue hid the caption on
               three of the four agent KPI cards, so the label renders whenever
               either part is present. -->
          @if (subLabel()) {
            <p class="mt-2 text-body-sm text-neutral-500 dark:text-neutral-400">
              @if (subValue() !== undefined && subValue() !== '') {
                <span class="font-mono tabular-nums font-medium text-neutral-700 dark:text-neutral-300">{{ subValue() }}</span>
                <span class="ml-1">{{ subLabel() }}</span>
              } @else {
                <span>{{ subLabel() }}</span>
              }
            </p>
          }

          @if (trend()) {
            <p class="mt-2 text-body-sm flex items-center gap-1" [class]="trendClass()">
              <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                      [attr.d]="trendUp() ? 'M5 10l7-7m0 0l7 7m-7-7v18' : 'M19 14l-7 7m0 0l-7-7m7 7V5'" />
              </svg>
              {{ trend() }}
            </p>
          }

          @if (config().showBulletChart && config().bulletConfig) {
            <app-bullet-chart 
              [config]="config().bulletConfig!" 
              class="mt-3"
            />
          }
        </div>

        <div class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" [class]="iconBgClass()">
          <svg class="w-5 h-5" [class]="iconTextClass()" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" [attr.d]="iconPath()" />
          </svg>
        </div>
      </div>
    </article>
  `,
  styles: [],
})
export class KpiCardComponent {
  // Individual inputs for backward compatibility
  label = input.required<string>();
  value = input.required<number | string>();
  suffix = input<string>('');
  icon = input<KpiIcon>('chart-bar');
  color = input<KpiColor>('neutral');
  subValue = input<number | string | undefined>(undefined);
  subLabel = input<string>('');
  trend = input<string>('');
  trendUp = input<boolean>(true);
  isPrimary = input<boolean>(false);
  showBulletChart = input<boolean>(false);
  bulletConfig = input<BulletChartConfig | undefined>(undefined);

  // Computed config object for new API
  config = computed(() => ({
    label: this.label(),
    value: this.value(),
    suffix: this.suffix(),
    icon: this.icon(),
    color: this.color(),
    subValue: this.subValue(),
    subLabel: this.subLabel(),
    trend: this.trend(),
    trendUp: this.trendUp(),
    isPrimary: this.isPrimary(),
    showBulletChart: this.showBulletChart(),
    bulletConfig: this.bulletConfig(),
  }));

  formattedValue = computed(() => {
    const val = this.config().value;
    if (typeof val === 'number') {
      return val.toLocaleString();
    }
    return val;
  });

  cardClasses = computed(() => {
    const cfg = this.config();
    const colors = COLOR_CLASSES[cfg.color];
    // Non-primary cards previously got only a tinted border and no surface, so
    // they rendered transparent over the page background instead of as cards.
    // They now use the standard card surface; `isPrimary` keeps the colour wash.
    const base = 'kpi-card-hover';
    if (cfg.isPrimary) {
      return `${base} ${colors.bg} ${colors.border}`;
    }
    return `${base} bg-white dark:bg-neutral-900 ${colors.border}`;
  });

  iconPath = computed(() => ICONS[this.config().icon] || ICONS['chart-bar']);

  iconBgClass = computed(() => {
    const cfg = this.config();
    const colors = COLOR_CLASSES[cfg.color];
    return colors.iconBg;
  });

  iconTextClass = computed(() => {
    const cfg = this.config();
    const colors = COLOR_CLASSES[cfg.color];
    return colors.iconText;
  });

  testId = computed(() => 'kpi-card-' + this.label().toLowerCase().replace(/\s+/g, '-'));

  trendClass = computed(() => this.trendUp() ? 'text-success-600 dark:text-success-400' : 'text-danger-600 dark:text-danger-400');
}