import { Component, signal, computed, effect, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { WebSocketService } from '../../core/services/websocket.service';
import { VesselCallStatus, BerthStatus } from '@port-management/shared';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { forkJoin, catchError, of } from 'rxjs';
import { toast } from 'ngx-sonner';
// The agent stat cards are now written inline, so the generic KpiCard (with its
// icon tile and colour wash) is no longer used here. `ExtendedBerthStatus` is a
// type-only import.
import type { ExtendedBerthStatus } from '../../shared/components/berth-occupancy/berth-occupancy.component';
import { ActiveCallsComponent } from '../../shared/components/active-calls/active-calls.component';
import { StreamingChartComponent } from '../../shared/components/streaming-chart/streaming-chart.component';
import { PortBerthMapComponent } from '../../shared/components/port-berth-map/port-berth-map.component';
import { getShipMedia } from '../../shared/utils/ship-media.util';

// Type definitions for dashboard data
interface Berth {
  id: string;
  code: string;
  name: string;
  length: number;
  maxDraft: number;
  craneProfile: string;
  status: BerthStatus;
  liveStatus?: ExtendedBerthStatus;
  currentCall?: VesselCallDetail;
}

interface VesselCallDetail {
  id: string;
  vesselName: string;
  vesselType?: string;
  shippingLineCode: string;
  assignedWindow?: {
    start: string;
    end: string;
  };
}

interface VesselCall {
  id: string;
  vessel?: {
    name: string;
    imo: string;
    loa: number;
    beam: number;
    draft: number;
    type: string;
  };
  shippingLine?: {
    name: string;
    code: string;
  };
  requestedETA: string;
  requestedETD: string;
  assignedBerth?: {
    id: string;
    code: string;
    name: string;
  };
  assignedWindow?: {
    start: string;
    end: string;
  };
  actualETA?: string | null;
  actualETD?: string | null;
  status: VesselCallStatus;
  priority: number;
  tideWindow: {
    earliest: string;
    latest: string;
  };
  conflicts?: Array<{ callId: string }>;
  conflictingCallIds?: string[];
  updatedAt?: string;
  createdAt?: string;
}

interface SummaryData {
  totalBerths: number;
  occupiedBerths: number;
  utilizationPercent: number;
  callsToday: number;
  callsThisWeek: number;
  activeCalls: number;
  avgTurnaroundHours: number;
}

interface Notification {
  id: string;
  type: 'success' | 'info';
  title: string;
  message: string;
  timestamp: string;
}

interface ConflictAlert {
  id: string;
  callId: string;
  vessel?: { name: string };
  conflicts?: Array<{ callId: string }>;
  conflictingCallIds?: string[];
}

interface OptimizeResponse {
  optimized: number;
  failed: number;
  conflicts: unknown[];
}

type IntervalHandle = ReturnType<typeof setInterval>;

interface StreamingDataPoint {
  time: number;
  value: number;
  isAnomaly?: boolean;
}

interface ConflictAlertEvent {
  callId: string;
  conflictingCallIds: string[];
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, ActiveCallsComponent, StreamingChartComponent, PortBerthMapComponent],
  templateUrl: './dashboard.component.html',
  styles: [],
})
export class DashboardComponent implements OnInit, OnDestroy {
  authService = inject(AuthService);
  private wsService = inject(WebSocketService);
  private http = inject(HttpClient);

  isLoading = signal(true);
  isOptimizing = signal(false);
  /** True when the last dashboard fetch failed, so an error can be shown
   *  instead of an empty state that looks like a genuinely empty account. */
  loadError = signal(false);

  summaryData = signal<SummaryData | null>(null);

  berthsWithStatus = signal<Berth[]>([]);
  allCalls = signal<VesselCall[]>([]);
  conflictAlerts = signal<ConflictAlert[]>([]);
  todaysCalls = signal<VesselCall[]>([]);

  // Map-ready berths: enrich currentCall with vesselType from allCalls
  mapBerths = computed(() => {
    const calls = this.allCalls();
    const callMap = new Map(calls.map(c => [c.id, c]));
    return this.berthsWithStatus().map(b => {
      if (b.currentCall) {
        const full = callMap.get(b.currentCall.id);
        return {
          ...b,
          currentCall: {
            ...b.currentCall,
            vesselType: full?.vessel?.type,
          },
        };
      }
      return b;
    });
  });

  /**
   * Berths for the agent quay view, with the vessel type filled in from the
   * agent's own calls so their ships are drawn correctly.
   */
  agentMapBerths = computed(() => {
    const byBerthCode = new Map(
      this.myCalls()
        .filter((c) => c.assignedBerth)
        .map((c) => [c.assignedBerth!.code, c])
    );
    return this.berthsWithStatus().map((b) => {
      const mine = byBerthCode.get(b.code);
      if (b.currentCall && mine) {
        return {
          ...b,
          currentCall: { ...b.currentCall, vesselType: mine.vessel?.type },
        };
      }
      return b;
    });
  });

  /** How many berths are free right now — the figure that matters pre-request. */
  freeBerthCount = computed(
    () => this.berthsWithStatus().filter((b) => (b.liveStatus || b.status) === 'FREE').length
  );

  myCalls = signal<VesselCall[]>([]);
  myVesselsCount = signal<number>(0);
  notifications = signal<Notification[]>([]);

  // Streaming chart data
  berthUtilizationHistory = signal<StreamingDataPoint[]>([]);
  activeCallsHistory = signal<StreamingDataPoint[]>([]);

  // Cockpit & Live Movement Matrix UI state
  cockpitView = signal<'split' | 'map' | 'cards'>('split');
  queueSearch = signal<string>('');

  filteredQueueCalls = computed(() => {
    const q = this.queueSearch().trim().toLowerCase();
    const list = this.allCalls();
    if (!q) return list.slice(0, 12);
    return list
      .filter((c) =>
        (c.vessel?.name || '').toLowerCase().includes(q) ||
        (c.vessel?.imo || '').toLowerCase().includes(q) ||
        (c.shippingLine?.code || '').toLowerCase().includes(q) ||
        (c.assignedBerth?.code || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  });

  occupiedBerthsCount = computed(() =>
    this.berthsWithStatus().filter((b) => (b.liveStatus || b.status) === 'OCCUPIED' || (b.liveStatus || b.status) === 'BERTHED').length
  );

  isConnected = computed(() => this.wsService.isConnected());
  connectionStatus = computed(() => this.wsService.isConnected() ? 'Live Connected' : 'Offline');

  // Port Ops computed stats
  pendingRequestsCount = computed(() =>
    this.allCalls().filter((c: VesselCall) => c.status === VesselCallStatus.REQUESTED).length
  );

  confirmedCount = computed(() =>
    this.allCalls().filter((c: VesselCall) => c.status === VesselCallStatus.CONFIRMED).length
  );

  berthedCount = computed(() =>
    this.allCalls().filter((c: VesselCall) => c.status === VesselCallStatus.BERTHED).length
  );

  departedCount = computed(() =>
    this.allCalls().filter((c: VesselCall) => c.status === VesselCallStatus.DEPARTED).length
  );

  upcomingScheduleCalls = computed(() => {
    const today = this.todaysCalls();
    if (today.length > 0) return today;
    return this.allCalls()
      .filter((c: VesselCall) =>
        c.status === VesselCallStatus.CONFIRMED ||
        c.status === VesselCallStatus.BERTHED ||
        c.status === VesselCallStatus.REQUESTED
      )
      .slice(0, 8);
  });

  // Shipping Agent computed stats
  shippingLineLabel = computed(() => {
    const firstWithLine = this.myCalls().find((c: VesselCall) => c.shippingLine?.name);
    if (firstWithLine?.shippingLine) {
      return `${firstWithLine.shippingLine.name} (${firstWithLine.shippingLine.code}) — Fleet Operations`;
    }
    return 'Shipping Line — Active Fleet & Calls';
  });

  myActiveCalls = computed(() =>
    this.myCalls().filter((c: VesselCall) =>
      (c.status === VesselCallStatus.CONFIRMED || c.status === VesselCallStatus.BERTHED)
    )
  );

  upcomingETACount = computed(() =>
    this.myCalls().filter((c: VesselCall) =>
      (c.status === VesselCallStatus.REQUESTED || c.status === VesselCallStatus.CONFIRMED) &&
      new Date(c.requestedETA) > new Date()
    ).length
  );

  /** Arrivals inside the next 24 hours — the agent's working horizon. */
  arrivingNext24h = computed(() => {
    const now = Date.now();
    const horizon = now + 24 * 3_600_000;
    return this.myCalls().filter((c: VesselCall) => {
      if (c.status !== VesselCallStatus.REQUESTED && c.status !== VesselCallStatus.CONFIRMED) {
        return false;
      }
      const eta = new Date(c.requestedETA).getTime();
      return Number.isFinite(eta) && eta >= now && eta <= horizon;
    }).length;
  });

  /** Calls still waiting on a berth, soonest ETA first — the agent's follow-up queue. */
  awaitingBerthCalls = computed(() =>
    this.myCalls()
      .filter((c: VesselCall) => c.status === VesselCallStatus.REQUESTED && !c.assignedBerth)
      .sort((a, b) => new Date(a.requestedETA).getTime() - new Date(b.requestedETA).getTime())
      .slice(0, 5)
  );

  awaitingBerthCount = computed(() =>
    this.myCalls().filter((c: VesselCall) =>
      c.status === VesselCallStatus.REQUESTED && !c.assignedBerth
    ).length
  );

  /**
   * The soonest upcoming (or currently overdue) arrival that is not yet
   * berthed/departed, with a human-readable countdown. Drives the "Next
   * Arrival" band so the most time-sensitive item is never buried in the list.
   */
  nextArrival = computed<{ call: VesselCall; relative: string; urgent: boolean } | null>(() => {
    const candidates = this.myCalls()
      .filter(
        (c) =>
          c.status === VesselCallStatus.REQUESTED ||
          c.status === VesselCallStatus.CONFIRMED
      )
      .filter((c) => Number.isFinite(new Date(c.requestedETA).getTime()))
      .sort((a, b) => new Date(a.requestedETA).getTime() - new Date(b.requestedETA).getTime());

    const call = candidates[0];
    if (!call) return null;

    const diffMs = new Date(call.requestedETA).getTime() - Date.now();
    const hours = Math.round(Math.abs(diffMs) / 3_600_000);

    let relative: string;
    let urgent: boolean;
    if (diffMs < 0) {
      relative = hours < 1 ? 'ETA just passed' : `ETA ${hours}h overdue`;
      urgent = true;
    } else if (hours < 1) {
      relative = 'Arriving within the hour';
      urgent = true;
    } else if (hours < 24) {
      relative = `Arriving in ${hours}h`;
      urgent = hours <= 6;
    } else {
      relative = `Arriving in ${Math.round(hours / 24)}d`;
      urgent = false;
    }

    return { call, relative, urgent };
  });

  private refreshInterval: IntervalHandle | null = null;
  private streamingInterval: IntervalHandle | null = null;

  constructor() {
    this.setupWebSocketListeners();
  }

  ngOnInit(): void {
    this.loadDashboardData();
    this.refreshInterval = setInterval(() => this.loadDashboardData(), 30000);
    // The streaming telemetry charts only render in the Port Ops branch, but
    // this timer previously ran for shipping agents too — waking the app every
    // 5s to push synthetic points into charts that were never displayed.
    if (this.authService.isPortOps()) {
      this.startStreamingData();
    }
  }

  ngOnDestroy(): void {
    if (this.refreshInterval) clearInterval(this.refreshInterval);
    if (this.streamingInterval) clearInterval(this.streamingInterval);
  }

  private loadDashboardData(): void {
    if (this.authService.isPortOps()) {
      this.loadPortOpsDashboard();
    } else {
      this.loadAgentDashboard();
    }
  }

  /** Manual retry from the error banner. */
  refreshNow(): void {
    this.isLoading.set(true);
    this.loadDashboardData();
  }

  private loadPortOpsDashboard(): void {
    const baseUrl = environment.apiUrl;

    forkJoin({
      summary: this.http.get<{ data: SummaryData | null }>(`${baseUrl}/reports/summary`).pipe(catchError(() => of({ data: null }))),
      berths: this.http.get<{ data: Berth[] }>(`${baseUrl}/berths?limit=50`).pipe(catchError(() => of({ data: [] }))),
      allCalls: this.http.get<{ data: VesselCall[] }>(`${baseUrl}/vessel-calls?limit=100`).pipe(catchError(() => of({ data: [] }))),
      todaysCalls: this.http.get<{ data: VesselCall[] }>(`${baseUrl}/vessel-calls?dateFrom=${this.formatDateForApi(new Date())}&limit=50`).pipe(catchError(() => of({ data: [] }))),
    }).subscribe(({ summary, berths, allCalls, todaysCalls }) => {
      // Mirrors the agent path: a null summary means the request failed.
      this.loadError.set(summary.data === null);
      this.summaryData.set(summary.data);

      const berthsWithStatus = berths.data.map((berth: Berth) => ({
        ...berth,
        liveStatus: this.wsService.getBerthStatus(berth.id) || berth.status,
      }));
      this.berthsWithStatus.set(berthsWithStatus);
      this.allCalls.set(allCalls.data);

      const conflicts = allCalls.data.filter((call: VesselCall) =>
        call.conflicts && call.conflicts.length > 0
      );
      this.conflictAlerts.set(conflicts.map(c => ({
        id: c.id,
        callId: c.id,
        vessel: c.vessel ? { name: c.vessel.name } : undefined,
        conflicts: c.conflicts,
        conflictingCallIds: c.conflictingCallIds,
      })));
      this.todaysCalls.set(todaysCalls.data);
      this.isLoading.set(false);
    });
  }

  private loadAgentDashboard(): void {
    const baseUrl = environment.apiUrl;

    // `total` is the server's full count; only 1 vessel is fetched because the
    // list itself is not rendered here and the count is all the KPI needs.
    // Requesting `limit=100` previously made "Fleet Vessels" silently wrong for
    // any agent with more than 100 vessels if `total` were ever absent.
    forkJoin({
      myCalls: this.http
        .get<{ data: VesselCall[]; total?: number }>(`${baseUrl}/vessel-calls?limit=100&sortBy=requestedETA&sortOrder=desc`)
        .pipe(catchError(() => of(null))),
      vessels: this.http
        .get<{ data: unknown[]; total?: number }>(`${baseUrl}/vessels?limit=1`)
        .pipe(catchError(() => of(null))),
      // Agents are allowed to read berths, and seeing which are free is the
      // context they need before requesting one. The quay view used to be
      // Port Ops only, so agents had no way to see the terminal at all.
      berths: this.http
        .get<{ data: Berth[] }>(`${baseUrl}/berths?limit=50`)
        .pipe(catchError(() => of({ data: [] as Berth[] }))),
    }).subscribe(({ myCalls, vessels, berths }) => {
      // A failed request is surfaced instead of being rendered as a genuine
      // "no calls yet" empty state, which previously made an outage or an
      // expired session look like an empty account.
      this.loadError.set(!myCalls || !vessels);

      const calls = myCalls?.data ?? [];
      this.myCalls.set(calls);
      this.myVesselsCount.set(vessels?.total ?? vessels?.data.length ?? 0);
      this.berthsWithStatus.set(
        berths.data.map((b: Berth) => ({
          ...b,
          liveStatus: this.wsService.getBerthStatus(b.id) || b.status,
        }))
      );

      const notifs: Notification[] = calls
        .filter((c: VesselCall) => c.assignedBerth || c.status === VesselCallStatus.CONFIRMED || c.status === VesselCallStatus.BERTHED)
        // Most recently updated first, so "Recent Updates" is actually recent;
        // previously this took whatever 5 the API happened to return first.
        .slice()
        .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
        .slice(0, 5)
        .map((c: VesselCall) => ({
          id: c.id,
          type: (c.status === VesselCallStatus.BERTHED ? 'success' : 'info') as 'success' | 'info',
          title: c.status === VesselCallStatus.BERTHED
            ? 'Vessel Berthed'
            : c.assignedBerth
              ? 'Berth Assigned'
              : 'Call Confirmed',
          message: `${c.vessel?.name || 'Vessel'} — ${c.assignedBerth ? `Berth ${c.assignedBerth.code}` : 'Awaiting berth'}`,
          timestamp: c.updatedAt || c.createdAt || new Date().toISOString(),
        }));
      this.notifications.set(notifs);
      this.isLoading.set(false);
    });
  }

  private startStreamingData(): void {
    // Initialize with some historical data
    const now = Date.now();
    const utilizationHistory: StreamingDataPoint[] = [];
    const callsHistory: StreamingDataPoint[] = [];
    
    for (let i = 59; i >= 0; i--) {
      const time = now - i * 5000; // 5 second intervals
      const baseUtilization = this.summaryData()?.utilizationPercent || 65;
      const baseCalls = this.summaryData()?.activeCalls || 12;
      
      utilizationHistory.push({
        time,
        value: Math.max(0, Math.min(100, baseUtilization + (Math.random() - 0.5) * 10)),
      });
      
      callsHistory.push({
        time,
        value: Math.max(0, baseCalls + Math.floor((Math.random() - 0.5) * 4)),
      });
    }
    
    this.berthUtilizationHistory.set(utilizationHistory);
    this.activeCallsHistory.set(callsHistory);

    // Update every 5 seconds with new data points
    this.streamingInterval = setInterval(() => {
      const time = Date.now();
      const currentUtilization = this.summaryData()?.utilizationPercent || 65;
      const currentCalls = this.summaryData()?.activeCalls || 12;
      
      this.berthUtilizationHistory.update(history => {
        const newHistory = [...history];
        newHistory.push({
          time,
          value: Math.max(0, Math.min(100, currentUtilization + (Math.random() - 0.5) * 8)),
        });
        // Keep last 60 points (5 minutes)
        if (newHistory.length > 60) newHistory.shift();
        return newHistory;
      });
      
      this.activeCallsHistory.update(history => {
        const newHistory = [...history];
        newHistory.push({
          time,
          value: Math.max(0, currentCalls + Math.floor((Math.random() - 0.5) * 3)),
        });
        if (newHistory.length > 60) newHistory.shift();
        return newHistory;
      });
    }, 5000);
  }

  optimizePendingCalls(): void {
    if (this.isOptimizing()) return;
    this.isOptimizing.set(true);
    this.http.post<OptimizeResponse>(
      `${environment.apiUrl}/vessel-calls/optimize`,
      {}
    ).subscribe({
      next: (res) => {
        this.isOptimizing.set(false);
        if (res.optimized === 0 && res.failed === 0) {
          toast.info('No pending vessel calls to auto-assign');
        } else if (res.optimized > 0) {
          toast.success(`Auto-assigned ${res.optimized} vessel call${res.optimized === 1 ? '' : 's'}${res.failed > 0 ? `, ${res.failed} unallocated` : ''}`);
        } else {
          toast.warning(`Could not auto-assign ${res.failed} vessel call${res.failed === 1 ? '' : 's'}`);
        }
        this.loadPortOpsDashboard();
      },
      error: () => {
        this.isOptimizing.set(false);
        toast.error('Failed to run auto-allocation');
      },
    });
  }

  // These effects write to signals in response to incoming WebSocket state, so
  // they must opt into `allowSignalWrites`. Without it Angular throws NG0600
  // ("Writing to signals is not allowed in a `computed` or an `effect`") the
  // first time a berth status or call update arrives, which broke the dashboard.
  private setupWebSocketListeners(): void {
    effect(() => {
      const statusMap = this.wsService.berthStatus$();
      this.berthsWithStatus.update((berths) =>
        berths.map((b) => ({
          ...b,
          liveStatus: statusMap.get(b.id) || b.status,
        }))
      );
    }, { allowSignalWrites: true });

    effect(() => {
      const update = this.wsService.callUpdates$();
      if (update) {
        this.loadDashboardData();
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const alert = this.wsService.alerts$();
      if (alert) {
        this.conflictAlerts.update((alerts) => [
          {
            id: alert.callId,
            callId: alert.callId,
            conflictingCallIds: alert.conflictingCallIds,
          },
          ...alerts.slice(0, 9),
        ]);
        toast.warning('Berth conflict detected', {
          description: `Call ${alert.callId.substring(0, 8)} has ${alert.conflictingCallIds.length} conflicting assignment(s)`,
        });
      }
    }, { allowSignalWrites: true });
  }

  getStatusClass(status: string): string {
    const base = 'px-2 py-0.5 text-[11px] font-medium rounded-full ';
    switch (status) {
      case VesselCallStatus.REQUESTED:
        return base + 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300';
      case VesselCallStatus.CONFIRMED:
        return base + 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300';
      case VesselCallStatus.BERTHED:
        return base + 'bg-success-100 text-success-700 dark:bg-success-900/40 dark:text-success-300';
      case VesselCallStatus.DEPARTED:
        return base + 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300';
      case VesselCallStatus.CANCELLED:
        return base + 'bg-danger-100 text-danger-700 dark:bg-danger-900/40 dark:text-danger-300';
      default:
        return base + 'bg-neutral-100 text-neutral-700';
    }
  }

  // Both guard against missing/unparseable input, which previously rendered
  // the literal string "Invalid Date" in the UI.
  formatTime(dateString?: string | Date | null): string {
    if (!dateString) return '—';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  formatDateTime(dateString?: string | Date | null): string {
    if (!dateString) return '—';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatDateForApi(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  getShipPhoto(type?: string | null): string {
    return getShipMedia(type).src;
  }

  getVesselTypeLabel(type?: string | null): string {
    return getShipMedia(type).label;
  }

  hasConflict(berthId: string): boolean {
    return this.allCalls().some(
      (c) => c.assignedBerth?.id === berthId && c.conflicts && c.conflicts.length > 0
    );
  }
}