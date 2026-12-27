import { Component, signal, computed, effect, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { VesselCallService } from '../vessel-call.service';
import { BerthService } from '../../berths/berth.service';
import { VesselCall, VesselCallWithDetails, VesselCallStatus, BerthAllocationSuggestion, Berth } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '@port-management/shared';

@Component({
  selector: 'app-vessel-call-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  template: `
    <div class="p-4 lg:p-6">
      <div class="max-w-4xl mx-auto">
        @if (isLoading()) {
          <div class="p-8 text-center">
            <svg class="animate-spin h-8 w-8 mx-auto text-primary-700 dark:text-primary-300" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        } @else if (call()) {
          <!-- Breadcrumb -->
          <div class="mb-4">
            <a routerLink="/vessel-calls" class="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 dark:text-primary-300 hover:underline">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Back to Vessel Calls
            </a>
          </div>

          <!-- Header -->
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
              <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">{{ call()!.vessel.name }}</h1>
              <p class="text-neutral-600 dark:text-primary-200 mt-1">
                {{ call()!.shippingLine.code }} • {{ call()!.vessel.imo }}
              </p>
            </div>
            <div class="flex items-center gap-4 flex-wrap">
              <span class="px-3 py-1 rounded-full text-sm font-medium"
                    [class]="getStatusBadgeClass(call()!.status)">
                {{ call()!.status }}
              </span>
              <span class="px-2 py-1 text-xs font-medium rounded"
                    [class]="call()!.priority >= 4 ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' : 'bg-primary-50 text-primary-800 dark:bg-primary-900 dark:text-primary-200'">
                P{{ call()!.priority }}
              </span>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex flex-wrap gap-2 mb-6">
            @if (canEdit()) {
              <a [routerLink]="['edit']" class="btn btn-secondary">
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Edit
              </a>
            }
            @if (authService.isPortOps() && call()!.status === 'REQUESTED') {
              <button
                (click)="suggestAllocation()"
                [disabled]="isSuggesting()"
                class="btn-primary"
              >
                @if (isSuggesting()) {
                  <svg class="animate-spin h-4 w-4 mr-2" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Suggesting...
                } @else {
                  <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Suggest Berth
                }
              </button>
            }
            @if (authService.isPortOps() && call()!.status === 'REQUESTED') {
              <a [routerLink]="['/vessel-calls', call()!.id, 'assign']" class="btn-secondary">
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Assign Berth
              </a>
            }
            @if (canTransitionStatus()) {
              <div class="flex items-center gap-2">
                <select
                  [(ngModel)]="nextStatus"
                  (change)="transitionStatus()"
                  class="input w-auto"
                  [disabled]="isTransitioning()"
                >
                  <option value="">Status Action</option>
                  @for (status of availableTransitions(); track status) {
                    <option [value]="status">{{ getStatusLabel(status) }}</option>
                  }
                </select>
                @if (isTransitioning()) {
                  <svg class="animate-spin h-4 w-4 text-gray-400" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                }
              </div>
            }
            @if (canDelete()) {
              <button
                (click)="deleteCall()"
                class="btn-danger"
              >
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Delete
              </button>
            }
          </div>

          <!-- Suggestion Result -->
          @if (suggestion()) {
            <div class="card p-4 mb-6 border-l-4 border-primary-700 bg-primary-100 dark:bg-primary-800/60">
              <div class="flex items-start justify-between">
                <div>
                  <p class="font-medium text-primary-900 dark:text-primary-50">Berth Allocation Suggestion</p>
                  @if (suggestion()!.feasible) {
                    <p class="text-sm text-primary-700 dark:text-primary-200 mt-1">
                      Recommended: <strong>{{ suggestionBerth()?.code }}</strong> ({{ suggestionBerth()?.name }})
                      from {{ formatDateTime(suggestion()!.assignedWindow?.start) }} to {{ formatDateTime(suggestion()!.assignedWindow?.end) }}
                    </p>
                    <button
                      (click)="applySuggestion()"
                      class="btn-primary mt-2 text-sm"
                    >
                      Apply Suggestion
                    </button>
                  } @else {
                    <p class="text-sm text-primary-700 dark:text-primary-200 mt-1">{{ suggestion()!.reason }}</p>
                    @if (suggestion()!.conflicts && (suggestion()!.conflicts?.length ?? 0) > 0) {
                      <p class="text-xs text-primary-600 dark:text-primary-300 mt-1">
                        Conflicts with {{ suggestion()!.conflicts?.length }} existing call(s)
                      </p>
                    }
                  }
                </div>
                <button (click)="suggestion.set(null)" class="btn-ghost p-1">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          }

          <!-- Details Grid -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <!-- Basic Info -->
            <div class="card p-6">
              <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Call Details</h3>
              <dl class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Vessel</dt>
                  <dd class="font-medium">{{ call()!.vessel.name }} ({{ call()!.vessel.imo }})</dd>
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Type</dt>
                  <dd>{{ call()!.vessel.type }}</dd>
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Dimensions</dt>
                  <dd>{{ call()!.vessel.loa }}m × {{ call()!.vessel.beam }}m × {{ call()!.vessel.draft }}m</dd>
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Shipping Line</dt>
                  <dd class="font-medium">{{ call()!.shippingLine.name }} ({{ call()!.shippingLine.code }})</dd>
                </div>
              </dl>
            </div>

            <!-- Timeline -->
            <div class="card p-6">
              <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Timeline</h3>
              <dl class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Requested ETA</dt>
                  <dd class="font-medium">{{ formatDateTime(call()!.requestedETA) }}</dd>
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Requested ETD</dt>
                  <dd class="font-medium">{{ formatDateTime(call()!.requestedETD) }}</dd>
                  <dt class="text-sm text-gray-500 dark:text-gray-400">Tide Window</dt>
                  <dd class="col-span-2 text-sm">
                    {{ formatDateTime(call()!.tideWindow.earliest) }} - {{ formatDateTime(call()!.tideWindow.latest) }}
                  </dd>
                  @if (call()!.assignedWindow) {
                    <dt class="text-sm text-neutral-500 dark:text-neutral-400">Assigned Window</dt>
                    <dd class="col-span-2 text-sm font-medium text-primary-700 dark:text-primary-300">
                      {{ formatDateTime(call()!.assignedWindow?.start) }} - {{ formatDateTime(call()!.assignedWindow?.end) }}
                    </dd>
                  }
                  @if (call()!.actualETA) {
                    <dt class="text-sm text-neutral-500 dark:text-neutral-400">Actual ETA</dt>
                    <dd class="font-medium text-green-600 dark:text-green-400">{{ formatDateTime(call()!.actualETA) }}</dd>
                  }
                  @if (call()!.actualETD) {
                    <dt class="text-sm text-neutral-500 dark:text-neutral-400">Actual ETD</dt>
                    <dd class="font-medium text-primary-600 dark:text-primary-300">{{ formatDateTime(call()!.actualETD) }}</dd>
                  }
                </div>
              </dl>
            </div>

            <!-- Berth Assignment -->
            @if (call()!.assignedBerth) {
              <div class="card p-6 lg:col-span-2">
                <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
                  <svg class="w-5 h-5 text-primary-700 dark:text-primary-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  Assigned Berth
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p class="text-sm text-gray-500 dark:text-gray-400">Berth</p>
                    <p class="font-medium">{{ call()!.assignedBerth?.code }} - {{ call()!.assignedBerth?.name }}</p>
                  </div>
                  <div>
                    <p class="text-sm text-gray-500 dark:text-gray-400">Capacity</p>
                    <p>{{ call()!.assignedBerth?.length }}m × {{ call()!.assignedBerth?.maxDraft }}m draft</p>
                  </div>
                  <div>
                    <p class="text-sm text-gray-500 dark:text-gray-400">Crane</p>
                    <p>{{ call()!.assignedBerth?.craneProfile }}</p>
                  </div>
                </div>
                @if (call()!.assignedWindow) {
                  <div class="mt-4">
                    <div class="h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                      <div class="h-full bg-primary-700 dark:bg-primary-300 rounded-full transition-all duration-500"
                           [style.width.%]="getProgress(call()!.assignedWindow!)"></div>
                    </div>
                    <p class="text-sm text-gray-500 dark:text-gray-400 mt-1 text-right">
                      {{ getTimeRemaining(call()!.assignedWindow!.end) }}
                    </p>
                  </div>
                }
              </div>
            }

            <!-- Conflicts -->
            @if (call()!.conflicts && (call()!.conflicts?.length ?? 0) > 0) {
              <div class="card p-6 lg:col-span-2 border-l-4 border-red-500 bg-red-50 dark:bg-red-900/30">
                <h3 class="text-lg font-semibold text-red-800 dark:text-red-200 mb-4 flex items-center gap-2">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  Conflicts Detected ({{ call()!.conflicts?.length }})
                </h3>
                <div class="space-y-2">
                  @for (conflict of call()!.conflicts; track conflict.id) {
                    <div class="p-3 rounded-lg bg-red-100 dark:bg-red-900/50 border border-red-200 dark:border-red-800">
                      <p class="font-medium text-red-800 dark:text-red-200">{{ conflict.vessel?.name }}</p>
                      <p class="text-sm text-red-700 dark:text-red-300">
                        {{ formatDateTime(conflict.assignedWindow?.start) }} - {{ formatDateTime(conflict.assignedWindow?.end) }}
                        @if (conflict.assignedBerth) { • Berth {{ conflict.assignedBerth.code }} }
                      </p>
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          <!-- Status History (placeholder) -->
          <div class="card p-6">
            <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Status History</h3>
            <div class="space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-full bg-primary-700 flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div>
                  <p class="font-medium">Created as REQUESTED</p>
                  <p class="text-sm text-gray-500 dark:text-gray-400">{{ formatDateTime(call()!.createdAt) }}</p>
                </div>
              </div>
              @if (call()!.status !== 'REQUESTED') {
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-primary-700 flex items-center justify-center flex-shrink-0">
                    <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium">Confirmed</p>
                    <p class="text-sm text-gray-500 dark:text-gray-400">{{ formatDateTime(call()!.updatedAt) }}</p>
                  </div>
                </div>
              }
              @if (call()!.status === 'BERTHED' || call()!.status === 'DEPARTED') {
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                    <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium">Berthed (Actual ETA)</p>
                    <p class="text-sm text-gray-500 dark:text-gray-400">{{ call()!.actualETA ? formatDateTime(call()!.actualETA) : '—' }}</p>
                  </div>
                </div>
              }
              @if (call()!.status === 'DEPARTED') {
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-primary-500 flex items-center justify-center flex-shrink-0">
                    <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium">Departed (Actual ETD)</p>
                    <p class="text-sm text-gray-500 dark:text-gray-400">{{ call()!.actualETD ? formatDateTime(call()!.actualETD) : '—' }}</p>
                  </div>
                </div>
              }
              @if (call()!.status === 'CANCELLED') {
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0">
                    <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium">Cancelled</p>
                    <p class="text-sm text-gray-500 dark:text-gray-400">{{ formatDateTime(call()!.updatedAt) }}</p>
                  </div>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="p-8 text-center">
            @if (loadError()?.status === 404) {
              <svg class="w-12 h-12 mx-auto text-amber-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <p class="font-semibold text-gray-700 dark:text-gray-300">Vessel Call Not Found</p>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">{{ loadError()!.message }}</p>
            } @else if (loadError()) {
              <svg class="w-12 h-12 mx-auto text-red-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <p class="font-semibold text-gray-700 dark:text-gray-300">Load Error</p>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">{{ loadError()!.message }}</p>
            } @else {
              <svg class="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <p class="text-gray-500 dark:text-gray-400">Vessel call not found</p>
            }
            <a routerLink="/vessel-calls" class="btn-primary mt-4 inline-flex">Back to Vessel Calls</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [],
})
export class VesselCallDetailComponent implements OnInit {
  vesselCallService = inject(VesselCallService);
  berthService = inject(BerthService);
  authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  call = signal<VesselCallWithDetails | null>(null);
  isLoading = signal(true);
  loadError = signal<{ status: number; message: string } | null>(null);
  isSuggesting = signal(false);
  isTransitioning = signal(false);
  suggestion = signal<BerthAllocationSuggestion | null>(null);
  allBerths = signal<Berth[]>([]);
  nextStatus = '';

  ngOnInit(): void {
    this.berthService.getBerths({ limit: 100 }).subscribe({
      next: (res) => this.allBerths.set(res.data),
    });
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.loadCall(id);
      }
    });
  }

  private loadCall(id: string): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.vesselCallService.getVesselCall(id).subscribe({
      next: (res) => {
        this.call.set(res.data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        const status = err?.status ?? 0;
        const message = status === 404
          ? 'Vessel call not found — it may have been deleted or the link is invalid.'
          : status === 403
            ? 'You do not have permission to view this vessel call.'
            : `Failed to load vessel call (HTTP ${status || 'network error'}).`;
        this.loadError.set({ status, message });
        toast.error(status === 404 ? 'Vessel call not found' : 'Failed to load vessel call');
      },
    });
  }

  canEdit(): boolean {
    if (this.authService.isPortOps()) {
      return ['REQUESTED', 'CANCELLED'].includes(this.call()?.status || '');
    }
    return this.call()?.status === 'REQUESTED' || this.call()?.status === 'CANCELLED';
  }

  canDelete(): boolean {
    return ['REQUESTED', 'CANCELLED'].includes(this.call()?.status || '');
  }

  canTransitionStatus(): boolean {
    if (!this.authService.isPortOps()) return false;
    const status = this.call()?.status;
    return status === 'CONFIRMED' || status === 'BERTHED';
  }

  availableTransitions = computed(() => {
    const status = this.call()?.status;
    if (status === 'CONFIRMED') return ['BERTHED', 'CANCELLED'] as VesselCallStatus[];
    if (status === 'BERTHED') return ['DEPARTED'] as VesselCallStatus[];
    return [] as VesselCallStatus[];
  });

  getStatusLabel(status: VesselCallStatus): string {
    const labels: Record<VesselCallStatus, string> = {
      REQUESTED: 'Request',
      CONFIRMED: 'Confirm',
      BERTHED: 'Mark Berthed',
      DEPARTED: 'Mark Departed',
      CANCELLED: 'Cancel',
    };
    return labels[status] || status;
  }

  async suggestAllocation(): Promise<void> {
    const call = this.call();
    if (!call) return;

    this.isSuggesting.set(true);
    try {
      const result = await this.vesselCallService.suggestAllocation(call.id).toPromise();
      this.suggestion.set(result || null);
      if (result?.feasible) {
        toast.success('Berth suggestion generated');
      } else {
        toast.warning('No feasible berth found', { description: result?.reason });
      }
    } catch {
      toast.error('Failed to generate suggestion');
    } finally {
      this.isSuggesting.set(false);
    }
  }

  applySuggestion(): void {
    const s = this.suggestion();
    const c = this.call();
    if (!s || !c || !s.feasible || !s.assignedBerthId || !s.assignedWindow) return;

    this.vesselCallService.assignBerth(c.id, {
      berthId: s.assignedBerthId,
      windowStart: new Date(s.assignedWindow.start).toISOString(),
      windowEnd: new Date(s.assignedWindow.end).toISOString(),
    }).subscribe({
      next: () => {
        toast.success('Berth assigned successfully');
        this.suggestion.set(null);
        this.loadCall(c.id);
      },
      error: () => toast.error('Failed to assign berth'),
    });
  }

  async transitionStatus(): Promise<void> {
    const call = this.call();
    if (!call || !this.nextStatus) return;

    this.isTransitioning.set(true);
    try {
      await this.vesselCallService.updateStatus(call.id, this.nextStatus as VesselCallStatus).toPromise();
      toast.success(`Status updated to ${this.getStatusLabel(this.nextStatus as VesselCallStatus)}`);
      this.nextStatus = '';
      this.loadCall(call.id);
    } catch {
      toast.error('Failed to update status');
    } finally {
      this.isTransitioning.set(false);
    }
  }

  deleteCall(): void {
    const c = this.call();
    if (c && confirm(`Delete vessel call for "${c.vessel?.name}"?`)) {
      this.vesselCallService.deleteVesselCall(c.id).subscribe({
        next: () => {
          toast.success('Vessel call deleted');
          this.router.navigate(['/vessel-calls']);
        },
        error: (err) => {
          if (err.error?.code === 'INVALID_STATUS') {
            toast.error('Cannot delete vessel call in current status');
          } else {
            toast.error('Failed to delete vessel call');
          }
        },
      });
    }
  }

  suggestionBerth = computed<Berth | null>(() => {
    const s = this.suggestion();
    if (!s?.assignedBerthId) return null;
    return this.allBerths().find((b) => b.id === s.assignedBerthId) || null;
  });

  getStatusBadgeClass(status: VesselCallStatus): string {
    const base = 'px-3 py-1 rounded-full text-sm font-medium ';
    switch (status) {
      case 'REQUESTED': return base + 'bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300';
      case 'CONFIRMED': return base + 'bg-primary-200 text-primary-900 dark:bg-primary-700 dark:text-primary-100';
      case 'BERTHED': return base + 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300';
      case 'DEPARTED': return base + 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300';
      case 'CANCELLED': return base + 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      default: return base + 'bg-neutral-100 text-neutral-700';
    }
  }

  formatDateTime(dateString?: string | Date | null): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getProgress(window: { start: string | Date; end: string | Date }): number {
    const start = new Date(window.start).getTime();
    const end = new Date(window.end).getTime();
    const now = Date.now();

    if (now <= start) return 0;
    if (now >= end) return 100;

    return ((now - start) / (end - start)) * 100;
  }

  getTimeRemaining(endString: string | Date): string {
    const end = new Date(endString).getTime();
    const now = Date.now();
    const diff = end - now;

    if (diff <= 0) return 'Departed';

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) return `${hours}h ${minutes}m remaining`;
    return `${minutes}m remaining`;
  }
}