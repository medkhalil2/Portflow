import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BerthStatus, VesselCallStatus } from '@port-management/shared';

export type ExtendedBerthStatus = BerthStatus | 'BERTHED';

interface BerthWithStatus {
  id: string;
  code: string;
  name: string;
  length: number;
  maxDraft: number;
  craneProfile: string;
  status: BerthStatus;
  liveStatus?: ExtendedBerthStatus;
  currentCall?: {
    id: string;
    vesselName: string;
    shippingLineCode: string;
    assignedWindow?: {
      start: string;
      end: string;
    };
  };
}

type BerthCardStatus = 'FREE' | 'OCCUPIED' | 'BERTHED' | 'MAINTENANCE';

@Component({
  selector: 'app-berth-occupancy',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './berth-occupancy.component.html',
  styles: [],
})
export class BerthOccupancyComponent {
  berths = input.required<BerthWithStatus[]>();
  showHeader = input<boolean>(true);

  // Computed stats
  freeCount = computed(() => this.berths().filter(b => this.getEffectiveStatus(b) === 'FREE').length);
  occupiedCount = computed(() => this.berths().filter(b => this.getEffectiveStatus(b) === 'OCCUPIED').length);
  berthedCount = computed(() => this.berths().filter(b => this.getEffectiveStatus(b) === 'BERTHED').length);
  maintenanceCount = computed(() => this.berths().filter(b => this.getEffectiveStatus(b) === 'MAINTENANCE').length);
  utilizationPercent = computed(() => {
    const total = this.berths().length;
    if (total === 0) return 0;
    return Math.round(((this.occupiedCount() + this.berthedCount()) / total) * 100);
  });

  getEffectiveStatus(berth: BerthWithStatus): BerthCardStatus {
    const liveStatus = berth.liveStatus as string;
    const status = berth.status as string;
    if (liveStatus === 'BERTHED' || status === 'BERTHED') return 'BERTHED';
    if (liveStatus === 'OCCUPIED' || status === 'OCCUPIED') return 'OCCUPIED';
    if (status === 'MAINTENANCE') return 'MAINTENANCE';
    return 'FREE';
  }

  isOccupied(berth: BerthWithStatus): boolean {
    const status = this.getEffectiveStatus(berth);
    return status === 'OCCUPIED' || status === 'BERTHED';
  }

  getStatusBadgeClass(status: BerthCardStatus): string {
    const base = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium flex-shrink-0';
    switch (status) {
      case 'FREE':
        return `${base} bg-success-100 dark:bg-success-900/40 text-success-700 dark:text-success-300`;
      case 'OCCUPIED':
        return `${base} bg-warning-100 dark:bg-warning-900/40 text-warning-700 dark:text-warning-300`;
      case 'BERTHED':
        return `${base} bg-success-100 dark:bg-success-900/40 text-success-700 dark:text-success-300`;
      case 'MAINTENANCE':
        return `${base} bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300`;
      default:
        return `${base} bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300`;
    }
  }

  getStatusDotClass(status: BerthCardStatus): string {
    switch (status) {
      case 'FREE':
        return 'w-2 h-2 rounded-full bg-success-500';
      case 'OCCUPIED':
        return 'w-2 h-2 rounded-full bg-warning-500 animate-pulse';
      case 'BERTHED':
        return 'w-2 h-2 rounded-full bg-success-500';
      case 'MAINTENANCE':
        return 'w-2 h-2 rounded-full bg-neutral-500';
      default:
        return 'w-2 h-2 rounded-full bg-neutral-500';
    }
  }

  getCardClass(berth: BerthWithStatus): string {
    const status = this.getEffectiveStatus(berth);
    const base = 'berth-card group block rounded-xl border p-4 transition-all duration-150 hover:shadow-sm';
    switch (status) {
      case 'FREE':
        return `${base} berth-card-free`;
      case 'OCCUPIED':
        return `${base} berth-card-occupied`;
      case 'BERTHED':
        return `${base} berth-card-berthed`;
      case 'MAINTENANCE':
        return `${base} berth-card-maintenance`;
      default:
        return `${base} berth-card-free`;
    }
  }

  formatTime(dateString: string): string {
    return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  formatDateTime(dateString: string): string {
    return new Date(dateString).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getTimeRemaining(endTime: string): string {
    const end = new Date(endTime).getTime();
    const now = Date.now();
    const diff = end - now;
    if (diff <= 0) return 'Ended';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h ${minutes}m left`;
    return `${minutes}m left`;
  }

  getProgressPercent(window: { start: string; end: string }): number {
    const start = new Date(window.start).getTime();
    const end = new Date(window.end).getTime();
    const now = Date.now();
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round(((now - start) / (end - start)) * 100);
  }
}