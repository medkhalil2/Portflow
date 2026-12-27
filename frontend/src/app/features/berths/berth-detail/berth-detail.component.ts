import { Component, signal, computed, effect, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { BerthService } from '../berth.service';
import { VesselCallService } from '../../vessel-calls/vessel-call.service';
import { Berth, VesselCall, VesselCallStatus, BerthStatus } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '@port-management/shared';

@Component({
  selector: 'app-berth-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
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
        } @else if (berth()) {
          <!-- Breadcrumb -->
          <div class="mb-4">
            <a routerLink="/berths" class="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 dark:text-primary-300 hover:underline">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Back to Berths
            </a>
          </div>

          <!-- Header -->
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
              <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">{{ berth()!.code }} - {{ berth()!.name }}</h1>
              <p class="text-neutral-600 dark:text-primary-200 mt-1">{{ berth()!.length }}m × {{ berth()!.maxDraft }}m draft • {{ berth()!.craneProfile }}</p>
            </div>
            <div class="flex items-center gap-4">
              <span class="px-3 py-1 rounded-full text-xs font-medium"
                    [class]="getStatusBadgeClass(berth()!.status)">
                {{ berth()!.status }}
              </span>
              @if (authService.isPortOps()) {
                <div class="flex gap-2">
                  <a [routerLink]="['edit']" class="btn btn-secondary">
                    <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Edit
                  </a>
                  <button
                    (click)="deleteBerth()"
                    class="btn-danger"
                  >
                    <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete
                  </button>
                </div>
              }
            </div>
          </div>

          <!-- Specs Grid -->
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div class="card p-5">
              <p class="text-sm text-gray-500 dark:text-gray-400">Length</p>
              <p class="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">{{ berth()!.length }}m</p>
            </div>
            <div class="card p-5">
              <p class="text-sm text-gray-500 dark:text-gray-400">Max Draft</p>
              <p class="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">{{ berth()!.maxDraft }}m</p>
            </div>
            <div class="card p-5">
              <p class="text-sm text-gray-500 dark:text-gray-400">Crane Profile</p>
              <p class="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">{{ berth()!.craneProfile }}</p>
            </div>
            <div class="card p-5">
              <p class="text-sm text-gray-500 dark:text-gray-400">Coordinates</p>
              <p class="text-sm font-medium text-gray-900 dark:text-gray-100 mt-1">{{ berth()!.coordinates.lat.toFixed(4) }}, {{ berth()!.coordinates.lng.toFixed(4) }}</p>
            </div>
          </div>

          <!-- Current Vessel -->
          @if (currentCall()) {
            <div class="card p-6 mb-6">
              <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
                <svg class="w-5 h-5 text-primary-700 dark:text-primary-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Currently Berthed
              </h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p class="text-sm text-gray-500 dark:text-gray-400">Vessel</p>
                  <p class="font-medium text-gray-900 dark:text-gray-100">{{ currentCall()!.vesselName }}</p>
                  <p class="text-sm text-gray-500 dark:text-gray-400">IMO: {{ currentCall()!.vesselImo }}</p>
                </div>
                <div>
                  <p class="text-sm text-gray-500 dark:text-gray-400">Status</p>
                  <span class="px-2 py-1 text-sm font-medium rounded-full"
                        [class]="getCallStatusClass(currentCall()!.status)">
                    {{ currentCall()!.status }}
                  </span>
                </div>
                <div>
                  <p class="text-sm text-gray-500 dark:text-gray-400">Window Start</p>
                  <p class="font-medium">{{ formatDateTime(currentCall()!.assignedWindow?.start) }}</p>
                </div>
                <div>
                  <p class="text-sm text-gray-500 dark:text-gray-400">Window End</p>
                  <p class="font-medium">{{ formatDateTime(currentCall()!.assignedWindow?.end) }}</p>
                </div>
              </div>
              @if (currentCall()!.assignedWindow) {
                <div class="mt-4">
                  <div class="h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                    <div class="h-full bg-primary-700 dark:bg-primary-300 rounded-full transition-all duration-500"
                         [style.width.%]="getProgress(currentCall()!.assignedWindow!)"></div>
                  </div>
                  <p class="text-sm text-gray-500 dark:text-gray-400 mt-1 text-right">
                    {{ getTimeRemaining(currentCall()!.assignedWindow!.end) }}
                  </p>
                </div>
              }
            </div>
          } @else {
            <div class="card p-6 mb-6 text-center text-gray-500 dark:text-gray-400">
              <svg class="w-12 h-12 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              <p>No vessel currently assigned</p>
            </div>
          }

          <!-- Upcoming Calls -->
          <div class="card p-6">
            <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Upcoming Schedule</h3>
            @if (upcomingCalls().length === 0) {
              <p class="text-gray-500 dark:text-gray-400">No upcoming calls scheduled</p>
            } @else {
              <div class="space-y-3">
                @for (call of upcomingCalls(); track call.id) {
                  <div class="p-4 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-800 flex items-center justify-center">
                          <svg class="w-5 h-5 text-primary-700 dark:text-primary-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                          </svg>
                        </div>
                        <div>
                          <p class="font-medium text-gray-900 dark:text-gray-100">{{ call.vesselName }}</p>
                          <p class="text-sm text-gray-500 dark:text-gray-400">{{ call.shippingLineCode }} • {{ call.status }}</p>
                        </div>
                      </div>
                      <div class="text-right sm:text-right text-sm text-gray-500 dark:text-gray-400">
                        <div>{{ formatDateTime(call.requestedETA) }} - {{ formatDateTime(call.requestedETD) }}</div>
                        @if (call.assignedWindow) {
                          <div class="text-primary-700 dark:text-primary-300">
                            Assigned: {{ formatDateTime(call.assignedWindow.start) }} - {{ formatDateTime(call.assignedWindow.end) }}
                          </div>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <div class="p-8 text-center">
            <svg class="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <p class="text-gray-500 dark:text-gray-400">Berth not found</p>
            <a routerLink="/berths" class="btn-primary mt-4 inline-flex">Back to Berths</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [],
})
export class BerthDetailComponent implements OnInit {
  berthService = inject(BerthService);
  vesselCallService = inject(VesselCallService);
  authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  berth = signal<Berth | null>(null);
  isLoading = signal(true);
  currentCall = signal<any>(null);
  upcomingCalls = signal<any[]>([]);

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.loadBerth(id);
      }
    });
  }

  private loadBerth(id: string): void {
    this.isLoading.set(true);
    this.berthService.getBerth(id).subscribe({
      next: (res) => {
        this.berth.set(res.data);
        this.isLoading.set(false);
        this.loadCalls(id);
      },
      error: () => {
        this.isLoading.set(false);
        toast.error('Failed to load berth');
      },
    });
  }

  private loadCalls(berthId: string): void {
    // Get current call
    this.vesselCallService.getVesselCalls({
      berthId,
      status: 'BERTHED',
      limit: 1,
    }).subscribe({
      next: (res) => {
        if (res.data.length > 0) {
          this.currentCall.set(res.data[0]);
        }
      },
    });

    // Get upcoming calls
    this.vesselCallService.getVesselCalls({
      berthId,
      status: 'CONFIRMED',
      limit: 10,
    }).subscribe({
      next: (res) => {
        this.upcomingCalls.set(res.data);
      },
    });
  }

  getStatusBadgeClass(status: BerthStatus): string {
    const base = 'px-3 py-1 rounded-full text-xs font-medium ';
    switch (status) {
      case 'FREE': return base + 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300';
      case 'OCCUPIED': return base + 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      case 'MAINTENANCE': return base + 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300';
      default: return base + 'bg-gray-100 text-gray-700';
    }
  }

  getCallStatusClass(status: VesselCallStatus): string {
    const base = 'px-2 py-1 text-sm font-medium rounded-full ';
    switch (status) {
      case 'REQUESTED': return base + 'bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300';
      case 'CONFIRMED': return base + 'bg-primary-200 text-primary-900 dark:bg-primary-700 dark:text-primary-100';
      case 'BERTHED': return base + 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300';
      case 'DEPARTED': return base + 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300';
      case 'CANCELLED': return base + 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      default: return base + 'bg-neutral-100 text-neutral-700';
    }
  }

  formatDateTime(dateString: string | undefined): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getProgress(window: { start: string; end: string }): number {
    const start = new Date(window.start).getTime();
    const end = new Date(window.end).getTime();
    const now = Date.now();

    if (now <= start) return 0;
    if (now >= end) return 100;

    return ((now - start) / (end - start)) * 100;
  }

  getTimeRemaining(endString: string): string {
    const end = new Date(endString).getTime();
    const now = Date.now();
    const diff = end - now;

    if (diff <= 0) return 'Departed';

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) return `${hours}h ${minutes}m remaining`;
    return `${minutes}m remaining`;
  }

  deleteBerth(): void {
    const b = this.berth();
    if (b && confirm(`Delete berth "${b.code}"? This action cannot be undone.`)) {
      this.berthService.deleteBerth(b.id).subscribe({
        next: () => {
          toast.success('Berth deleted');
          this.router.navigate(['/berths']);
        },
        error: (err) => {
          if (err.error?.code === 'BERTH_IN_USE') {
            toast.error('Cannot delete berth with active vessel calls');
          } else {
            toast.error('Failed to delete berth');
          }
        },
      });
    }
  }
}

import { inject } from '@angular/core';