import { Component, input, signal, computed, effect, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

interface DataPoint {
  time: number;
  value: number;
  isAnomaly?: boolean;
}

interface StreamingChartConfig {
  maxPoints?: number;
  updateInterval?: number;
  yAxisLabel?: string;
  xAxisLabel?: string;
  showGrid?: boolean;
  showAnomalies?: boolean;
  anomalyThreshold?: number; // standard deviations
  color?: string;
  backgroundColor?: string;
}

@Component({
  selector: 'app-streaming-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card p-4" [style.--chart-primary]="config().color || 'var(--chart-primary)'" [style.--chart-bg]="config().backgroundColor || 'var(--chart-bg)'">
      @if (showHeader()) {
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-heading-sm font-semibold text-neutral-900 dark:text-neutral-100">{{ title() }}</h3>
            @if (subtitle()) {
              <p class="text-body-sm text-neutral-500 dark:text-neutral-400">{{ subtitle() }}</p>
            }
          </div>
          <div class="flex items-center gap-2">
            @if (config().showAnomalies) {
              <button
                type="button"
                (click)="togglePause()"
                [attr.aria-pressed]="isPaused()"
                class="btn btn-ghost btn-sm gap-1.5"
                [attr.aria-label]="isPaused() ? 'Resume live updates' : 'Pause live updates'"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  @if (isPaused()) {
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M14.752 15.612l7.524-7.524a1.414 1.414 0 00-2.01-2.01L12.74 13.604 9.43 10.29a1.414 1.414 0 00-2.01 2.01l3.13 3.13" />
                  } @else {
                    <rect x="6" y="4" width="4" height="16" />
                    <rect x="14" y="4" width="4" height="16" />
                  }
                </svg>
                <span class="text-label-sm">{{ isPaused() ? 'Resume' : 'Pause' }}</span>
              </button>
            }
            <div class="flex items-center gap-1.5 text-body-sm font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
              <span>{{ currentValue()?.toLocaleString() || '—' }}</span>
              @if (config().yAxisLabel) {
                <span class="text-neutral-400 dark:text-neutral-500">{{ config().yAxisLabel }}</span>
              }
              @if (trend() !== 0) {
                <span [class]="trend() > 0 ? 'text-success-600 dark:text-success-400' : 'text-danger-600 dark:text-danger-400'">
                  {{ trend() > 0 ? '↑' : '↓' }} {{ absTrend().toFixed(1) }}%
                </span>
              }
            </div>
          </div>
        </div>
      }

      <div class="relative" style="height: {{ height() }}px;">
        <canvas
          #chartCanvas
          [attr.width]="canvasWidth()"
          [attr.height]="canvasHeight()"
          class="w-full h-full"
          role="img"
          [attr.aria-label]="ariaLabel()"
        ></canvas>
        
        @if (isPaused()) {
          <div class="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-neutral-900/80 backdrop-blur-sm z-10 pointer-events-none">
            <span class="badge badge-neutral px-3 py-1.5">Live Updates Paused</span>
          </div>
        }
        
        @if (loading()) {
          <div class="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-neutral-900/80 backdrop-blur-sm z-10">
            <div class="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
              <svg class="animate-spin h-5 w-5 text-primary-600" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span class="text-body-sm">Loading...</span>
            </div>
          </div>
        }
      </div>

      @if (config().showAnomalies && anomalies().length > 0) {
        <div class="mt-4 p-3 rounded-lg bg-warning-50 dark:bg-warning-900/30 border border-warning-200 dark:border-warning-800">
          <div class="flex items-center gap-2 mb-2">
            <svg class="w-4 h-4 text-warning-600 dark:text-warning-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <h4 class="text-body-sm font-semibold text-warning-900 dark:text-warning-100">Anomalies Detected</h4>
          </div>
          <div class="space-y-1 max-h-32 overflow-y-auto">
            @for (anomaly of anomalies(); track anomaly.time) {
              <div class="text-caption text-warning-800 dark:text-warning-200 flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-warning-500"></span>
                <span>{{ formatTime(anomaly.time) }}</span>
                <span class="font-mono tabular-nums">{{ anomaly.value.toLocaleString() }}</span>
                <span class="text-warning-600 dark:text-warning-400">({{ anomaly.deviation > 0 ? '+' : '' }}{{ anomaly.deviation.toFixed(1) }}σ)</span>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [],
})
export class StreamingChartComponent implements OnInit, OnDestroy {
  title = input.required<string>();
  subtitle = input<string>('');
  data = input<DataPoint[]>([]);
  config = input<StreamingChartConfig>({});
  showHeader = input<boolean>(true);
  height = input<number>(200);
  loading = input<boolean>(false);

  @ViewChild('chartCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  private ctx: CanvasRenderingContext2D | null = null;
  private animationFrame: number | null = null;
  private updateTimer: ReturnType<typeof setInterval> | null = null;
  private lastDataLength = 0;

  isPaused = signal(false);
  anomalies = signal<Array<{ time: number; value: number; deviation: number }>>([]);
  currentValue = signal<number | null>(null);
  trend = signal<number>(0);

  absTrend = computed(() => Math.abs(this.trend()));

  canvasWidth = computed(() => {
    const canvas = this.canvasRef?.nativeElement;
    return canvas ? canvas.clientWidth * (window.devicePixelRatio || 1) : 800;
  });

  canvasHeight = computed(() => {
    const canvas = this.canvasRef?.nativeElement;
    return canvas ? canvas.clientHeight * (window.devicePixelRatio || 1) : this.height() * (window.devicePixelRatio || 1);
  });

  ngOnInit(): void {
    this.initCanvas();
    this.startUpdates();
  }

  ngOnDestroy(): void {
    this.stopUpdates();
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
  }

  private initCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();
    this.draw();
    
    // Handle resize
    const resizeObserver = new ResizeObserver(() => {
      this.resizeCanvas();
      this.draw();
    });
    resizeObserver.observe(canvas);
  }

  private resizeCanvas(): void {
    if (!this.ctx) return;
    const canvas = this.canvasRef.nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);
  }

  private startUpdates(): void {
    const interval = this.config().updateInterval || 1000;
    this.updateTimer = setInterval(() => {
      if (!this.isPaused()) {
        this.checkAnomalies();
        this.calculateTrend();
        this.currentValue.set(this.data()[this.data().length - 1]?.value || null);
        this.draw();
      }
    }, interval);
  }

  private stopUpdates(): void {
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
  }

  togglePause(): void {
    this.isPaused.update(v => !v);
  }

  private checkAnomalies(): void {
    if (!this.config().showAnomalies) return;
    
    const points = this.data();
    if (points.length < 10) return;

    const values = points.map(p => p.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length);
    
    const threshold = this.config().anomalyThreshold || 2;
    const newAnomalies = points
      .filter(p => p.isAnomaly !== true && Math.abs(p.value - mean) > threshold * stdDev)
      .slice(-5)
      .map(p => ({
        time: p.time,
        value: p.value,
        deviation: (p.value - mean) / stdDev,
      }));

    if (newAnomalies.length > 0) {
      this.anomalies.update(prev => [...prev, ...newAnomalies].slice(-10));
      // Mark as detected
      points.forEach(p => {
        if (newAnomalies.some(a => a.time === p.time)) {
          p.isAnomaly = true;
        }
      });
    }
  }

  private calculateTrend(): void {
    const points = this.data();
    if (points.length < 2) {
      this.trend.set(0);
      return;
    }
    
    const recent = points.slice(-10);
    const first = recent[0].value;
    const last = recent[recent.length - 1].value;
    
    if (first === 0) {
      this.trend.set(0);
    } else {
      this.trend.set(((last - first) / first) * 100);
    }
  }

  private draw(): void {
    if (!this.ctx) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const points = this.data();
    
    if (points.length === 0) return;

    const cfg = this.config();
    const maxPoints = cfg.maxPoints || 300;
    const visiblePoints = points.slice(-maxPoints);
    
    // Clear
    this.ctx.clearRect(0, 0, width, height);
    
    // Calculate bounds
    const values = visiblePoints.map(p => p.value);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal || 1;
    const padding = range * 0.1;
    const yMin = minVal - padding;
    const yMax = maxVal + padding;
    
    const now = Date.now();
    const timeRange = cfg.maxPoints ? maxPoints * (cfg.updateInterval || 1000) : 300000;
    const xMin = now - timeRange;
    const xMax = now;
    
    // Draw grid
    if (cfg.showGrid !== false) {
      this.drawGrid(width, height, xMin, xMax, yMin, yMax);
    }
    
    // Draw area
    this.drawArea(visiblePoints, width, height, xMin, xMax, yMin, yMax);
    
    // Draw line
    this.drawLine(visiblePoints, width, height, xMin, xMax, yMin, yMax);
    
    // Draw anomalies
    if (cfg.showAnomalies) {
      this.drawAnomalies(visiblePoints, width, height, xMin, xMax, yMin, yMax);
    }
    
    // Draw current value indicator
    this.drawCurrentIndicator(visiblePoints, width, height, xMin, xMax, yMin, yMax);
  }

  private drawGrid(width: number, height: number, xMin: number, xMax: number, yMin: number, yMax: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    
    ctx.strokeStyle = 'var(--chart-grid)';
    ctx.lineWidth = 1;
    
    // Vertical grid lines (time)
    const timeStep = (xMax - xMin) / 6;
    for (let i = 0; i <= 6; i++) {
      const x = (i / 6) * width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    
    // Horizontal grid lines (values)
    for (let i = 0; i <= 4; i++) {
      const y = (i / 4) * height;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  private drawArea(points: DataPoint[], width: number, height: number, xMin: number, xMax: number, yMin: number, yMax: number): void {
    if (!this.ctx || points.length < 2) return;
    const ctx = this.ctx;
    
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, 'var(--chart-primary)');
    gradient.addColorStop(1, 'transparent');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    
    // Start from bottom left
    const firstX = this.mapX(points[0].time, xMin, xMax, width);
    const firstY = this.mapY(points[0].value, yMin, yMax, height);
    ctx.moveTo(firstX, height);
    ctx.lineTo(firstX, firstY);
    
    // Draw curve
    for (let i = 1; i < points.length; i++) {
      const x = this.mapX(points[i].time, xMin, xMax, width);
      const y = this.mapY(points[i].value, yMin, yMax, height);
      ctx.lineTo(x, y);
    }
    
    // Close path to bottom
    const lastX = this.mapX(points[points.length - 1].time, xMin, xMax, width);
    ctx.lineTo(lastX, height);
    ctx.closePath();
    ctx.fill();
  }

  private drawLine(points: DataPoint[], width: number, height: number, xMin: number, xMax: number, yMin: number, yMax: number): void {
    if (!this.ctx || points.length < 2) return;
    const ctx = this.ctx;
    
    ctx.strokeStyle = 'var(--chart-primary)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    ctx.beginPath();
    const firstX = this.mapX(points[0].time, xMin, xMax, width);
    const firstY = this.mapY(points[0].value, yMin, yMax, height);
    ctx.moveTo(firstX, firstY);
    
    for (let i = 1; i < points.length; i++) {
      const x = this.mapX(points[i].time, xMin, xMax, width);
      const y = this.mapY(points[i].value, yMin, yMax, height);
      ctx.lineTo(x, y);
    }
    
    ctx.stroke();
  }

  private drawAnomalies(points: DataPoint[], width: number, height: number, xMin: number, xMax: number, yMin: number, yMax: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    
    const anomalyPoints = points.filter(p => p.isAnomaly);
    for (const point of anomalyPoints) {
      const x = this.mapX(point.time, xMin, xMax, width);
      const y = this.mapY(point.value, yMin, yMax, height);
      
      // Draw anomaly marker
      ctx.fillStyle = 'var(--chart-danger)';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      
      // Inner white dot
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCurrentIndicator(points: DataPoint[], width: number, height: number, xMin: number, xMax: number, yMin: number, yMax: number): void {
    if (!this.ctx || points.length === 0) return;
    const ctx = this.ctx;
    
    const lastPoint = points[points.length - 1];
    const x = this.mapX(lastPoint.time, xMin, xMax, width);
    const y = this.mapY(lastPoint.value, yMin, yMax, height);
    
    // Draw vertical line
    ctx.strokeStyle = 'var(--chart-primary)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Draw current value circle
    ctx.fillStyle = 'var(--chart-primary)';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  private mapX(time: number, xMin: number, xMax: number, width: number): number {
    return ((time - xMin) / (xMax - xMin)) * width;
  }

  private mapY(value: number, yMin: number, yMax: number, height: number): number {
    return height - ((value - yMin) / (yMax - yMin)) * height;
  }

  formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  ariaLabel = computed(() => {
    const points = this.data();
    if (points.length === 0) return `${this.title()} chart with no data`;
    const current = points[points.length - 1];
    const trend = this.trend();
    return `${this.title()} live chart. Current value: ${current.value.toLocaleString()} ${this.config().yAxisLabel || ''}. Trend: ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'stable'} ${Math.abs(trend).toFixed(1)}%. ${points.length} data points.`;
  });
}