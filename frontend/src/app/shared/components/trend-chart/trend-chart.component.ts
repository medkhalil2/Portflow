import { Component, input, computed, effect, ViewChild, ElementRef, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';

interface TrendPoint {
  value: number;
  label?: string;
}

interface TrendChartConfig {
  color?: 'primary' | 'success' | 'warning' | 'danger' | 'accent';
  showArea?: boolean;
  showPoints?: boolean;
  height?: number;
  animate?: boolean;
}

@Component({
  selector: 'app-trend-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative" [style.height.px]="config().height || 60" role="img" [attr.aria-label]="ariaLabel()">
      <canvas
        #canvas
        class="w-full h-full"
        [attr.width]="canvasWidth()"
        [attr.height]="canvasHeight()"
      ></canvas>
      
      @if (config().showPoints && points().length > 0) {
        <div class="absolute inset-0 pointer-events-none" aria-hidden="true">
          @for (point of points(); track point.x; let i = $index) {
            <div 
              class="absolute w-2 h-2 rounded-full -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-neutral-900 border-2 shadow-sm transition-all duration-300"
              [style.left.%]="point.x"
              [style.bottom.%]="point.y"
              [style.border-color]="colorClass()"
              [class.opacity-0]="!hoverIndex() || hoverIndex() !== i"
              [class.scale-150]="hoverIndex() === i"
            ></div>
          }
        </div>
      }
    </div>
  `,
  styles: [],
})
export class TrendChartComponent implements OnInit, OnDestroy {
  data = input.required<TrendPoint[]>();
  config = input<TrendChartConfig>({});
  
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;
  
  private ctx: CanvasRenderingContext2D | null = null;
  private animationFrame: number | null = null;
  private animationProgress = 0;
  
  canvasWidth = computed(() => {
    const canvas = this.canvasRef?.nativeElement;
    return canvas ? canvas.clientWidth * (window.devicePixelRatio || 1) : 300;
  });
  
  canvasHeight = computed(() => {
    const canvas = this.canvasRef?.nativeElement;
    return canvas ? canvas.clientHeight * (window.devicePixelRatio || 1) : (this.config().height || 60) * (window.devicePixelRatio || 1);
  });
  
  points = computed(() => {
    const data = this.data();
    if (data.length < 2) return [];
    
    const values = data.map(d => d.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    
    return data.map((d, i) => ({
      x: (i / (data.length - 1)) * 100,
      y: ((d.value - min) / range) * 100,
      value: d.value,
      label: d.label,
    }));
  });
  
  colorClass = computed(() => {
    const color = this.config().color || 'primary';
    const colorMap: Record<string, string> = {
      primary: 'var(--chart-primary)',
      success: 'var(--chart-success)',
      warning: 'var(--chart-warning)',
      danger: 'var(--chart-danger)',
      accent: 'var(--chart-accent)',
    };
    return colorMap[color] || colorMap.primary;
  });
  
  trend = computed(() => {
    const data = this.data();
    if (data.length < 2) return 0;
    const first = data[0].value;
    const last = data[data.length - 1].value;
    if (first === 0) return 0;
    return ((last - first) / first) * 100;
  });
  
  isPositive = computed(() => this.trend() >= 0);
  
  hoverIndex = signal<number | null>(null);
  
  ngOnInit(): void {
    this.initCanvas();
    if (this.config().animate) {
      this.animate();
    } else {
      this.draw(1);
    }
  }
  
  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
  }
  
  private initCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();
    
    const resizeObserver = new ResizeObserver(() => {
      this.resizeCanvas();
      this.draw(this.config().animate ? this.animationProgress : 1);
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
  
  private animate(): void {
    const startTime = performance.now();
    const duration = 800;
    
    const tick = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      this.animationProgress = Math.min(elapsed / duration, 1);
      this.draw(this.animationProgress);
      
      if (this.animationProgress < 1) {
        this.animationFrame = requestAnimationFrame(tick);
      }
    };
    
    this.animationFrame = requestAnimationFrame(tick);
  }
  
  private draw(progress: number): void {
    if (!this.ctx) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const points = this.points();
    
    if (points.length < 2) return;
    
    this.ctx.clearRect(0, 0, width, height);
    
    const color = this.colorClass();
    const visiblePoints = Math.max(2, Math.floor(points.length * progress));
    const visible = points.slice(0, visiblePoints);
    
    // Draw area
    if (this.config().showArea !== false) {
      const gradient = this.ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, this.hexToRgba(color, 0.15));
      gradient.addColorStop(1, this.hexToRgba(color, 0));
      
      this.ctx.fillStyle = gradient;
      this.ctx.beginPath();
      this.ctx.moveTo(0, height);
      this.ctx.lineTo(this.mapX(visible[0].x, width), this.mapY(visible[0].y, height));
      
      for (let i = 1; i < visible.length; i++) {
        this.ctx.lineTo(this.mapX(visible[i].x, width), this.mapY(visible[i].y, height));
      }
      
      this.ctx.lineTo(this.mapX(visible[visible.length - 1].x, width), height);
      this.ctx.closePath();
      this.ctx.fill();
    }
    
    // Draw line
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    this.ctx.beginPath();
    this.ctx.moveTo(this.mapX(visible[0].x, width), this.mapY(visible[0].y, height));
    
    for (let i = 1; i < visible.length; i++) {
      this.ctx.lineTo(this.mapX(visible[i].x, width), this.mapY(visible[i].y, height));
    }
    
    this.ctx.stroke();
  }
  
  private mapX(percent: number, width: number): number {
    return (percent / 100) * width;
  }
  
  private mapY(percent: number, height: number): number {
    return height - (percent / 100) * height;
  }
  
  private hexToRgba(color: string, alpha: number): string {
    // Handle CSS variable
    if (color.startsWith('var(')) {
      return color.replace(')', ` / ${alpha})`).replace('var(', 'rgb(var(');
    }
    // Simple hex to rgba
    const hex = color.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  
  ariaLabel = computed(() => {
    const data = this.data();
    if (data.length === 0) return 'Empty trend chart';
    const trend = this.trend();
    const last = data[data.length - 1].value;
    return `Trend chart. Current value: ${last.toLocaleString()}. Trend: ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'stable'} ${Math.abs(trend).toFixed(1)}%. ${data.length} data points.`;
  });
}