import { Component, signal, computed, effect, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { VesselCallService } from '../vessel-calls/vessel-call.service';
import { BerthService } from '../berths/berth.service';
import { AuthService } from '../../core/services/auth.service';
import { Berth, VesselCall, VesselCallWithDetails, VesselCallStatus } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { getShipMedia } from '../../shared/utils/ship-media.util';

interface ScheduleEvent {
  id: string;
  berthId: string;
  call: VesselCallWithDetails;
  start: string;
  end: string;
  x: number;
  width: number;
}

const STATUS_FREE_DOT = 'w-2 h-2 rounded-full bg-emerald-500';
const STATUS_OCCUPIED_DOT = 'w-2 h-2 rounded-full bg-amber-500 animate-pulse';
const STATUS_MAINT_DOT = 'w-2 h-2 rounded-full bg-neutral-500';
const CONFLICT_DOT = 'w-2 h-2 rounded-full border-2 border-dashed border-red-500 bg-transparent';

@Component({
  selector: 'app-schedule',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './schedule.component.html',
  styles: [],
})
export class ScheduleComponent implements OnInit {
  protected readonly Math = Math;
  vesselCallService = inject(VesselCallService);
  berthService = inject(BerthService);
  authService = inject(AuthService);

  berths = signal<Berth[]>([]);
  calls = signal<VesselCallWithDetails[]>([]);
  isLoading = signal(false);
  isOptimizing = signal(false);
  selectedEvent = signal<ScheduleEvent | null>(null);
  inspectedCall = signal<VesselCallWithDetails | null>(null);
  weekStart = signal<Date>(new Date());
  rowHeight = 64;
  timeSlotWidth = 48;

  conflictCount = computed(() =>
    this.calls().filter((c) => c.conflicts && c.conflicts.length > 0).length
  );

  occupiedBerthCount = computed(() =>
    this.berths().filter((b) => b.status === 'OCCUPIED').length
  );

  quayCapacityPercent = computed(() => {
    const total = this.berths().length;
    if (!total) return 0;
    return Math.round((this.occupiedBerthCount() / total) * 100);
  });

  activeTargetCall = computed(() => {
    return (
      this.inspectedCall() ||
      this.calls().find((c) => c.conflicts && c.conflicts.length > 0) ||
      this.calls().find((c) => c.assignedBerthId) ||
      this.calls()[0] ||
      null
    );
  });

  ngOnInit(): void {
    this.loadData();
    this.alignWeekStart();
  }

  private alignWeekStart(): void {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    this.weekStart.set(new Date(d.setDate(diff)));
  }

  loadData(): void {
    this.isLoading.set(true);
    this.berthService.getBerths({ limit: 50 }).subscribe({
      next: (res) => { this.berths.set(res.data); },
      error: () => { toast.error('Failed to load berths'); },
    });
    this.vesselCallService.getVesselCalls({ limit: 200 }).subscribe({
      next: (res) => { this.calls.set(res.data); this.isLoading.set(false); },
      error: () => { this.isLoading.set(false); toast.error('Failed to load vessel calls'); },
    });
  }

  weekStartLabel = computed(() => this.weekStart().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  weekEndLabel = computed(() => { const end = new Date(this.weekStart()); end.setDate(end.getDate() + 6); return end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); });

  goToWeek(delta: number): void { const next = new Date(this.weekStart()); next.setDate(next.getDate() + delta * 7); this.weekStart.set(next); this.loadData(); }
  goToToday(): void { this.alignWeekStart(); this.loadData(); }
  refreshSchedule(): void { this.loadData(); }

  timeLabels = computed(() => Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`));
  gridWidth = computed(() => 32 + 24 * this.timeSlotWidth);
  timeColumnsWidth = computed(() => 24 * this.timeSlotWidth);

  getEventsForBerth(berthId: string): ScheduleEvent[] {
    const events: ScheduleEvent[] = [];
    this.calls().forEach((call) => {
      if (call.assignedBerthId === berthId && call.assignedWindow) {
        const start = new Date(call.assignedWindow.start);
        const end = new Date(call.assignedWindow.end);
        if (start >= this.weekStart() && start <= new Date(this.weekStart().getTime() + 7 * 24 * 60 * 60 * 1000)) {
          const x = ((start.getTime() - this.weekStart().getTime()) / (60 * 60 * 1000)) * this.timeSlotWidth;
          const width = ((end.getTime() - start.getTime()) / (60 * 60 * 1000)) * this.timeSlotWidth;
          events.push({ id: call.id, berthId, call, start: start.toISOString(), end: end.toISOString(), x, width });
        }
      }
    });
    return events;
  }

  getBerthStatusDotClass(status: string): string {
    switch (status) { case 'FREE': return STATUS_FREE_DOT; case 'OCCUPIED': return STATUS_OCCUPIED_DOT; default: return STATUS_MAINT_DOT; }
  }

  getEventClasses(status: VesselCallStatus, conflicts?: number): string {
    const base = 'h-full ';
    if (conflicts && conflicts > 0) return base + 'border-2 border-red-500 bg-red-500/20';
    switch (status) {
      case 'REQUESTED': return base + 'bg-neutral-300 dark:bg-neutral-600';
      case 'CONFIRMED': return base + 'bg-primary-700';
      case 'BERTHED': return base + 'bg-emerald-500';
      case 'DEPARTED': return base + 'bg-primary-500';
      case 'CANCELLED': return base + 'bg-red-500 opacity-50';
      default: return base + 'bg-neutral-300';
    }
  }

  isCurrentHour(hour: string): boolean {
    const now = new Date();
    if (now.toDateString() !== this.weekStart().toDateString() && now > this.weekStart() && now < new Date(this.weekStart().getTime() + 7 * 24 * 60 * 60 * 1000)) {
      return now.getHours() === parseInt(hour, 10);
    }
    return false;
  }

  currentTimePosition = computed(() => {
    const now = new Date();
    if (now < this.weekStart() || now > new Date(this.weekStart().getTime() + 7 * 24 * 60 * 60 * 1000)) return 0;
    const diffMs = now.getTime() - this.weekStart().getTime();
    return (diffMs / (60 * 60 * 1000)) * this.timeSlotWidth;
  });

  isCurrentTimeInView = computed(() => {
    const now = new Date();
    return now >= this.weekStart() && now <= new Date(this.weekStart().getTime() + 7 * 24 * 60 * 60 * 1000);
  });

  formatTime(iso?: string | Date | null): string { if (!iso) return '—'; return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }); }
  formatDateTime(iso?: string | Date | null): string { if (!iso) return '—'; return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); }

  getStatusLabel(status: VesselCallStatus): string {
    const labels: Record<VesselCallStatus, string> = { REQUESTED: 'Requested', CONFIRMED: 'Confirmed', BERTHED: 'Berthed', DEPARTED: 'Departed', CANCELLED: 'Cancelled' };
    return labels[status] || status;
  }

  selectEvent(event: ScheduleEvent): void {
    this.selectedEvent.set(event);
    this.inspectedCall.set(event.call);
  }
  closeModal(): void { this.selectedEvent.set(null); }

  runBatchOptimizer(): void {
    if (this.isOptimizing()) return;
    this.isOptimizing.set(true);
    this.vesselCallService.optimizeAll().subscribe({
      next: (res) => {
        this.isOptimizing.set(false);
        if (res.optimized === 0 && res.failed === 0) {
          toast.info('No pending vessel calls to auto-assign');
        } else if (res.optimized > 0) {
          toast.success(`Auto-assigned ${res.optimized} vessel call${res.optimized === 1 ? '' : 's'}${res.failed > 0 ? `, ${res.failed} unallocated` : ''}`);
        } else {
          toast.warning(`Could not auto-assign ${res.failed} vessel call${res.failed === 1 ? '' : 's'}`);
        }
        this.loadData();
      },
      error: () => {
        this.isOptimizing.set(false);
        toast.error('Failed to run batch optimizer');
      },
    });
  }

  getShipPhoto(type?: string | null): string {
    return getShipMedia(type).src;
  }

  getVesselTypeLabel(type?: string | null): string {
    return getShipMedia(type).label;
  }
}