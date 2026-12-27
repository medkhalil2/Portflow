import { Component, signal, computed, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { BerthService } from '../berth.service';
import { VesselCallService } from '../../vessel-calls/vessel-call.service';
import { Berth, BerthStatus, VesselCallWithDetails } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { AuthService } from '../../../core/services/auth.service';
import { PortBerthMapComponent, MapBerthItem } from '../../../shared/components/port-berth-map/port-berth-map.component';
import { getShipMedia } from '../../../shared/utils/ship-media.util';

const CARD_BG = 'bg-white dark:bg-neutral-900';
const CARD_BORDER = 'border-neutral-200 dark:border-neutral-700';
const CARD_HOVER = 'hover:border-amber-300/50 dark:hover:border-amber-600/30';
const TEXT_PRIMARY = 'text-neutral-900 dark:text-neutral-100';
const TEXT_SECONDARY = 'text-neutral-500 dark:text-neutral-400';
const TEXT_MUTED = 'text-neutral-400 dark:text-neutral-500';
const ACCENT = 'text-amber-600 dark:text-amber-400';
const ACCENT_BG = 'bg-amber-100 dark:bg-amber-900/40';
const ACCENT_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500';
const LIVE_RING = 'ring-2 ring-amber-500/50';
const STATUS_FREE_DOT = 'w-1.5 h-1.5 rounded-full bg-emerald-500';
const STATUS_FREE_BG = 'bg-emerald-100 dark:bg-emerald-900/40';
const STATUS_FREE_TEXT = 'text-emerald-700 dark:text-emerald-300';
const STATUS_OCCUPIED_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
const STATUS_OCCUPIED_BG = 'bg-amber-100 dark:bg-amber-900/40';
const STATUS_OCCUPIED_TEXT = 'text-amber-700 dark:text-amber-300';
const STATUS_BERTHED_DOT = 'w-1.5 h-1.5 rounded-full bg-emerald-500';
const STATUS_BERTHED_BG = 'bg-emerald-100 dark:bg-emerald-900/40';
const STATUS_BERTHED_TEXT = 'text-emerald-700 dark:text-emerald-300';
const STATUS_MAINT_DOT = 'w-1.5 h-1.5 rounded-full bg-neutral-500';
const STATUS_MAINT_BG = 'bg-neutral-100 dark:bg-neutral-800';
const STATUS_MAINT_TEXT = 'text-neutral-700 dark:text-neutral-300';
const PROGRESS_BG = 'bg-neutral-200 dark:bg-neutral-700';
const PROGRESS_FILL = 'bg-amber-500';
const ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
const ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';
const VESSEL_ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
const VESSEL_ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';

@Component({
  selector: 'app-berth-list',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, PortBerthMapComponent],
  templateUrl: './berth-list.component.html',
  styles: [],
})
export class BerthListComponent implements OnInit {
  protected readonly Math = Math;
  berthService = inject(BerthService);
  vesselCallService = inject(VesselCallService);
  authService = inject(AuthService);
  private router = inject(Router);

  berths = signal<Berth[]>([]);
  activeCalls = signal<VesselCallWithDetails[]>([]);
  isLoading = signal(false);
  total = signal(0);
  page = signal(1);
  limit = signal(20);

  searchControl = new FormControl('');
  statusControl = new FormControl<BerthStatus | ''>('');

  statusOptions = signal<BerthStatus[]>(['FREE', 'OCCUPIED', 'MAINTENANCE']);
  totalPages = computed(() => Math.ceil(this.total() / this.limit()));

  totalQuayLength = computed(() =>
    this.berths().reduce((sum, b) => sum + (b.length || 0), 0)
  );

  maxPermissibleDraft = computed(() => {
    const drafts = this.berths().map((b) => b.maxDraft || 0);
    return drafts.length ? Math.max(...drafts) : 0;
  });

  operationalCount = computed(() =>
    this.berths().filter((b) => b.status !== 'MAINTENANCE').length
  );

  craneBerthsCount = computed(() =>
    this.berths().filter((b) => b.craneProfile && b.craneProfile !== 'NONE').length
  );

  mapBerths = computed<MapBerthItem[]>(() => {
    const calls = this.activeCalls();
    return this.berths().map((b) => {
      const activeCall = calls.find(
        (c) => c.assignedBerthId === b.id && (c.status === 'BERTHED' || c.status === 'CONFIRMED')
      );
      return {
        ...b,
        liveStatus: activeCall?.status === 'BERTHED' ? 'BERTHED' : b.status,
        currentCall: activeCall
          ? {
            id: activeCall.id,
            vesselName: activeCall.vessel?.name,
            vesselType: activeCall.vessel?.type,
            shippingLineCode: activeCall.shippingLine?.code,
            assignedWindow: activeCall.assignedWindow ?? undefined,
          }
          : null,
      };
    });
  });

  ngOnInit(): void {
    this.setupFilters();
    this.loadBerths();
    this.loadActiveCalls();
  }

  private loadActiveCalls(): void {
    this.vesselCallService.getVesselCalls({ limit: 100 }).subscribe({
      next: (res) => this.activeCalls.set(res.data || []),
      error: () => { },
    });
  }

  getShipPhoto(type?: string | null): string {
    return getShipMedia(type).src;
  }

  private setupFilters(): void {
    this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => { this.page.set(1); this.loadBerths(); });
    this.statusControl.valueChanges.pipe(distinctUntilChanged()).subscribe(() => { this.page.set(1); this.loadBerths(); });
  }

  loadBerths(): void {
    this.isLoading.set(true);
    this.berthService.getBerths({ page: this.page(), limit: this.limit(), search: this.searchControl.value || undefined, status: this.statusControl.value || undefined }).subscribe({
      next: (res) => { this.berths.set(res.data); this.total.set(res.total); this.isLoading.set(false); },
      error: () => { this.isLoading.set(false); toast.error('Failed to load berths'); },
    });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) { this.page.set(page); this.loadBerths(); }
  }

  getEffectiveStatus(berth: Berth): BerthStatus { return berth.status; }

  isOccupied(berth: Berth): boolean {
    const status = this.getEffectiveStatus(berth);
    return status === 'OCCUPIED';
  }

  getStatusDotClass(status: BerthStatus): string {
    switch (status) { case 'FREE': return STATUS_FREE_DOT; case 'OCCUPIED': return STATUS_OCCUPIED_DOT; case 'MAINTENANCE': return STATUS_MAINT_DOT; default: return STATUS_MAINT_DOT; }
  }

  getStatusBadgeClass(status: BerthStatus): string {
    const base = 'text-[11px] font-medium px-1.5 py-0.5 rounded ';
    switch (status) {
      case 'FREE': return base + 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
      case 'OCCUPIED': return base + 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';
      case 'MAINTENANCE': return base + 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300';
      default: return base + 'bg-neutral-100 text-neutral-700';
    }
  }

  hasActiveFilters(): boolean {
    return !!(this.searchControl.value || this.statusControl.value);
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.statusControl.setValue('');
  }

  deleteBerth(id: string, code: string): void {
    if (confirm(`Delete berth "${code}"? This action cannot be undone.`)) {
      this.berthService.deleteBerth(id).subscribe({ next: () => { toast.success('Berth deleted'); this.loadBerths(); }, error: (err) => { if (err.error?.code === 'BERTH_IN_USE') { toast.error('Cannot delete berth with active vessel calls'); } else { toast.error('Failed to delete berth'); } } });
    }
  }
}
