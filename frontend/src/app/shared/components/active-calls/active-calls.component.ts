import { Component, input, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { VesselCallStatus } from '@port-management/shared';

interface VesselCall {
  id: string;
  vessel?: { name: string; imo: string; loa: number; beam: number; draft: number; type: string };
  shippingLine?: { name: string; code: string };
  requestedETA: string;
  requestedETD: string;
  assignedBerth?: { id: string; code: string; name: string };
  assignedWindow?: { start: string; end: string };
  actualETA?: string | null;
  actualETD?: string | null;
  status: VesselCallStatus;
  priority: number;
  // Optional: the list endpoint can omit it, and older calls may lack it.
  tideWindow?: { earliest: string; latest: string };
  updatedAt?: string;
  createdAt?: string;
}

type FilterTab = 'ALL' | 'ACTIVE' | 'PENDING' | 'COMPLETED';

const STATUS_CLASSES: Record<VesselCallStatus, string> = {
  REQUESTED: 'badge badge-neutral',
  CONFIRMED: 'badge badge-info',
  BERTHED: 'badge badge-success',
  DEPARTED: 'badge bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  CANCELLED: 'badge badge-danger',
};

/**
 * Each status carries an icon as well as a colour. Relying on colour alone to
 * distinguish REQUESTED / BERTHED / CANCELLED fails WCAG 1.4.1 and is
 * unreadable for colour-blind users — a real concern on an operational board
 * where status drives decisions.
 */
const STATUS_ICON_PATHS: Record<VesselCallStatus, string> = {
  REQUESTED: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  CONFIRMED: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  BERTHED: 'M12 3a2 2 0 100 4 2 2 0 000-4zm0 4v14m0 0c-4.5 0-8-3.1-8-7h2.5M12 21c4.5 0 8-3.1 8-7h-2.5M7 10h10',
  DEPARTED: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6',
  CANCELLED: 'M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

/** Human-readable status text, so the UI isn't showing raw enum values. */
const STATUS_TEXT: Record<VesselCallStatus, string> = {
  REQUESTED: 'Requested',
  CONFIRMED: 'Confirmed',
  BERTHED: 'Berthed',
  DEPARTED: 'Departed',
  CANCELLED: 'Cancelled',
};

@Component({
  selector: 'app-active-calls',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="card overflow-hidden">
      @if (showHeader()) {
        <div class="px-5 py-4 border-b border-neutral-200 dark:border-neutral-700">
          <div class="section-header">
            <div class="section-title">
              <div class="section-title-icon">
                <svg class="w-4 h-4 text-neutral-600 dark:text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              </div>
              <div class="section-title-text">
                <h2 class="text-body font-medium text-neutral-900 dark:text-neutral-100">Vessel calls</h2>
                <p class="text-body-sm text-neutral-500 dark:text-neutral-400 tabular-nums">{{ filteredCalls().length }} of {{ calls().length }}</p>
              </div>
            </div>
            <div class="section-actions">
              <div class="tab-group" role="tablist" aria-label="Filter vessel calls">
                @for (tab of tabs; track tab.key) {
                  <button
                    type="button"
                    role="tab"
                    [id]="'calls-tab-' + tab.key"
                    [attr.aria-selected]="activeTab() === tab.key"
                    [attr.aria-controls]="'calls-panel'"
                    (click)="activeTab.set(tab.key)"
                    [class]="activeTab() === tab.key ? 'tab tab-active' : 'tab tab-inactive'"
                  >
                    {{ tab.label }}
                    <!-- Per-tab counts let an agent see where their calls are
                         without clicking through every tab. -->
                    <span class="ml-1.5 tabular-nums opacity-70">{{ tabCounts()[tab.key] }}</span>
                  </button>
                }
              </div>
            </div>
          </div>
        </div>
      }

      <div
        id="calls-panel"
        role="tabpanel"
        [attr.aria-labelledby]="'calls-tab-' + activeTab()"
        class="divide-y divide-neutral-200 dark:divide-neutral-700"
      >
        @for (call of filteredCalls(); track call.id) {
          <a
            [routerLink]="['/vessel-calls', call.id]"
            class="vessel-call-row group"
          >
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <!-- Vessel. No icon tile: every row had the same glyph, so it
                   carried no information and only pushed the name inward. -->
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <p class="font-medium text-body-sm text-neutral-900 dark:text-neutral-100 truncate">
                    {{ call.vessel?.name || 'Unknown vessel' }}
                  </p>
                  @if (call.priority >= 4) {
                    <!-- Quiet text, not a glowing pill. 12px floor. -->
                    <span class="text-caption text-danger-700 dark:text-danger-400 flex-shrink-0 tabular-nums">
                      Priority {{ call.priority }}
                    </span>
                  }
                </div>
                <p class="text-caption text-neutral-500 dark:text-neutral-400 truncate mt-0.5 tabular-nums">
                  IMO {{ call.vessel?.imo || '—' }}
                  @if (call.vessel?.type) {
                    <span class="mx-1 text-neutral-300 dark:text-neutral-700">/</span>{{ vesselTypeLabel(call.vessel?.type) }}
                  }
                  @if (call.vessel?.loa) {
                    <span class="mx-1 text-neutral-300 dark:text-neutral-700">/</span>{{ call.vessel?.loa }}m
                  }
                </p>
              </div>

              <!-- Status & Times -->
              <div class="flex items-center justify-between sm:justify-end gap-4">
                <div class="text-left sm:text-right text-caption text-neutral-500 dark:text-neutral-400 space-y-0.5">
                  <div>
                    <span class="text-neutral-400 dark:text-neutral-500">ETA</span>
                    <span class="font-medium text-neutral-700 dark:text-neutral-300 ml-1 tabular-nums">{{ formatDateTime(call.requestedETA) }}</span>
                  </div>
                  <div>
                    <span class="text-neutral-400 dark:text-neutral-500">ETD</span>
                    <span class="font-medium text-neutral-700 dark:text-neutral-300 ml-1 tabular-nums">{{ formatDateTime(call.requestedETD) }}</span>
                  </div>
                  <!-- Relative time is what an agent actually acts on ("in 3h"
                       vs a timestamp they have to subtract from now). -->
                  @if (relativeEta(call); as rel) {
                    <div [class]="rel.urgent ? 'text-accent-700 dark:text-accent-400 font-semibold' : 'text-neutral-400 dark:text-neutral-500'">
                      {{ rel.text }}
                    </div>
                  }
                </div>

                <div class="flex flex-col items-end gap-1.5">
                  <!-- Icon + text, not colour alone (WCAG 1.4.1). -->
                  <span [class]="STATUS_CLASSES[call.status]" class="inline-flex items-center gap-1">
                    <svg class="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="STATUS_ICON_PATHS[call.status]" />
                    </svg>
                    {{ STATUS_TEXT[call.status] }}
                  </span>
                  @if (call.assignedBerth) {
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-accent-100 dark:bg-accent-900/40 text-accent-800 dark:text-accent-300 text-caption font-semibold">
                      Berth {{ call.assignedBerth.code }}
                    </span>
                  } @else {
                    <span class="text-caption text-neutral-400 dark:text-neutral-500">Unassigned</span>
                  }
                </div>
              </div>
            </div>

            <!-- Tide Window / Berth Progress -->
            @if (call.assignedWindow || call.status === VesselCallStatus.REQUESTED) {
              <div class="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800">
                <div class="flex items-center justify-between text-caption text-neutral-500 dark:text-neutral-400 mb-1">
                  <span>{{ call.assignedWindow ? 'Berth Window' : 'Tide Window' }}</span>
                  <span>
                    @if (call.assignedWindow) {
                      {{ formatDateTime(call.assignedWindow.start) }} – {{ formatTimeOnly(call.assignedWindow.end) }}
                    } @else if (call.tideWindow) {
                      {{ formatDateTime(call.tideWindow.earliest) }} – {{ formatTimeOnly(call.tideWindow.latest) }}
                    }
                  </span>
                </div>
                <!-- Exposed as a progressbar with a value, so the elapsed
                     portion of a berth/tide window is available to screen
                     readers rather than being purely visual. -->
                <div
                  class="progress-bar"
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-valuenow]="call.assignedWindow ? getAssignmentPercent(call) : getTideProgress(call)"
                  [attr.aria-label]="(call.assignedWindow ? 'Berth window' : 'Tide window') + ' elapsed for ' + (call.vessel?.name || 'vessel')"
                >
                  <div
                    class="progress-fill"
                    [ngClass]="call.assignedWindow ? 'progress-fill-success' : 'progress-fill-primary'"
                    [style.width.%]="call.assignedWindow ? getAssignmentPercent(call) : getTideProgress(call)"
                  ></div>
                </div>
              </div>
            }
          </a>
        }
      </div>

      @if (filteredCalls().length === 0) {
        <div class="empty-state p-8">
          <svg class="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          <!-- Distinguishes "nothing at all" from "nothing in this tab" — the
               generic message told agents with zero calls to switch tabs. -->
          @if (calls().length === 0) {
            <p class="empty-state-title">No vessel calls yet</p>
            <p class="empty-state-description">Request a berth to schedule your first vessel call.</p>
            <a routerLink="/vessel-calls/new" class="btn btn-primary btn-sm text-xs mt-3">Request Berth</a>
          } @else {
            <p class="empty-state-title">No {{ activeTab().toLowerCase() }} vessel calls</p>
            <p class="empty-state-description">
              You have {{ calls().length }} call{{ calls().length === 1 ? '' : 's' }} in other tabs.
            </p>
            <button type="button" (click)="activeTab.set('ALL')" class="btn btn-secondary btn-sm text-xs mt-3">
              Show all calls
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: [],
})
export class ActiveCallsComponent {
  calls = input.required<VesselCall[]>();
  showHeader = input<boolean>(true);

  activeTab = signal<FilterTab>('ALL');

  readonly tabs: { key: FilterTab; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'ACTIVE', label: 'Active' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'COMPLETED', label: 'Completed' },
  ];

  private matchesTab(call: VesselCall, tab: FilterTab): boolean {
    switch (tab) {
      case 'ACTIVE':
        return call.status === VesselCallStatus.CONFIRMED || call.status === VesselCallStatus.BERTHED;
      case 'PENDING':
        return call.status === VesselCallStatus.REQUESTED;
      case 'COMPLETED':
        return call.status === VesselCallStatus.DEPARTED;
      default:
        return true;
    }
  }

  filteredCalls = computed(() => {
    const tab = this.activeTab();
    const allCalls = this.calls();
    // Soonest arrival first: an operational list is read top-down, and the
    // next vessel to arrive is the one that matters most.
    const sorted = [...allCalls].sort(
      (a, b) => new Date(a.requestedETA).getTime() - new Date(b.requestedETA).getTime()
    );
    return tab === 'ALL' ? sorted : sorted.filter((c) => this.matchesTab(c, tab));
  });

  /** Count per tab, shown inline so agents can see where their calls are. */
  tabCounts = computed<Record<FilterTab, number>>(() => {
    const allCalls = this.calls();
    return {
      ALL: allCalls.length,
      ACTIVE: allCalls.filter((c) => this.matchesTab(c, 'ACTIVE')).length,
      PENDING: allCalls.filter((c) => this.matchesTab(c, 'PENDING')).length,
      COMPLETED: allCalls.filter((c) => this.matchesTab(c, 'COMPLETED')).length,
    };
  });

  protected readonly STATUS_CLASSES = STATUS_CLASSES;
  protected readonly STATUS_ICON_PATHS = STATUS_ICON_PATHS;
  protected readonly STATUS_TEXT = STATUS_TEXT;
  protected readonly VesselCallStatus = VesselCallStatus;

  /** `BULK_CARRIER` reads as `Bulk carrier`, not a raw enum. */
  vesselTypeLabel(type?: string | null): string {
    if (!type) return '';
    const words = type.replace(/_/g, ' ').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  // Guarded against missing/unparseable dates, which rendered "Invalid Date".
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

  formatTimeOnly(dateString?: string | Date | null): string {
    if (!dateString) return '—';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  getTideProgress(call: VesselCall): number {
    // `tideWindow` is absent on some payloads, and a zero-width window would
    // divide by zero — both previously produced NaN in the [style.width.%]
    // binding, collapsing the progress bar.
    const tide = call.tideWindow;
    if (!tide) return 0;
    const now = Date.now();
    const earliest = new Date(tide.earliest).getTime();
    const latest = new Date(tide.latest).getTime();
    if (!Number.isFinite(earliest) || !Number.isFinite(latest) || latest <= earliest) return 0;
    if (now <= earliest) return 0;
    if (now >= latest) return 100;
    return Math.round(((now - earliest) / (latest - earliest)) * 100);
  }

  /**
   * Relative ETA for calls that haven't arrived yet. Returns null for departed
   * or berthed calls, where a countdown is meaningless.
   * `urgent` marks arrivals inside 6 hours so they stand out in the list.
   */
  relativeEta(call: VesselCall): { text: string; urgent: boolean } | null {
    if (call.status === VesselCallStatus.DEPARTED || call.status === VesselCallStatus.CANCELLED) {
      return null;
    }
    const eta = new Date(call.requestedETA).getTime();
    if (!Number.isFinite(eta)) return null;

    const diffMs = eta - Date.now();
    const hours = Math.round(Math.abs(diffMs) / 3_600_000);

    if (diffMs < 0) {
      if (call.status === VesselCallStatus.BERTHED) return null;
      return { text: hours < 1 ? 'ETA passed' : `ETA ${hours}h overdue`, urgent: true };
    }
    if (hours < 1) return { text: 'Arriving within the hour', urgent: true };
    if (hours < 24) return { text: `Arriving in ${hours}h`, urgent: hours <= 6 };
    const days = Math.round(hours / 24);
    return { text: `Arriving in ${days}d`, urgent: false };
  }

  getAssignmentPercent(call: VesselCall): number {
    if (!call.assignedWindow) return 0;
    const now = Date.now();
    const start = new Date(call.assignedWindow.start).getTime();
    const end = new Date(call.assignedWindow.end).getTime();
    // Guard the same divide-by-zero / NaN cases as getTideProgress.
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round(((now - start) / (end - start)) * 100);
  }
}