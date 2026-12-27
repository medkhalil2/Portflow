import { Component, signal, computed, effect, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, startWith } from 'rxjs/operators';
import { VesselCallService } from '../vessel-call.service';
import { VesselService } from '../../vessels/vessel.service';
import { BerthService } from '../../berths/berth.service';
import { VesselCall, VesselCallWithDetails, VesselCallStatus, PaginatedResponse, Vessel, Berth } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '@port-management/shared';
import { getShipMedia } from '../../../shared/utils/ship-media.util';

@Component({
  selector: 'app-vessel-call-list',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  template: `
    <div class="p-4 lg:p-6 space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100">Vessel Calls</h1>
          <p class="text-gray-600 dark:text-gray-400 mt-1">
            {{ authService.isPortOps() ? 'Manage all vessel calls' : 'My vessel calls' }}
          </p>
        </div>
        <div class="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          @if (authService.isPortOps()) {
            <button
              (click)="optimizeAll()"
              [disabled]="isOptimizing()"
              class="btn-secondary"
            >
              @if (isOptimizing()) {
                <svg class="animate-spin h-4 w-4 mr-2" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Optimizing...
              } @else {
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                Auto-Assign All
              }
            </button>
          }
          <a routerLink="new" class="btn-primary">
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            New Vessel Call
          </a>
        </div>
      </div>

      <!-- Search & Filters -->
      <div class="card p-4 space-y-4">
        <div class="flex flex-col sm:flex-row gap-4">
          <div class="flex-1 relative">
            <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              [formControl]="searchControl"
              placeholder="Search by vessel name or IMO..."
              class="input pl-10"
            />
          </div>
          <select [formControl]="statusControl" class="input w-auto">
            <option value="">All Statuses</option>
            @for (status of statusOptions(); track status) {
              <option [value]="status">{{ status }}</option>
            }
          </select>
          <select [formControl]="berthControl" class="input w-auto">
            <option value="">All Berths</option>
            @for (berth of berths(); track berth.id) {
              <option [value]="berth.id">{{ berth.code }} - {{ berth.name }}</option>
            }
          </select>
          <div class="flex gap-2">
            <input type="date" [formControl]="dateFromControl" class="input w-auto" aria-label="From date" />
            <span class="self-center text-gray-400">to</span>
            <input type="date" [formControl]="dateToControl" class="input w-auto" aria-label="To date" />
          </div>
          @if (hasActiveFilters()) {
            <button type="button" (click)="clearFilters()" class="btn btn-secondary whitespace-nowrap">
              Clear filters
            </button>
          }
        </div>
      </div>

      <!-- Table -->
      <div class="card overflow-hidden">
        @if (isLoading()) {
          <div class="p-8 text-center">
            <svg class="animate-spin h-8 w-8 mx-auto text-primary-700 dark:text-primary-300" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p class="mt-2 text-gray-500 dark:text-gray-400">Loading vessel calls...</p>
          </div>
        } @else if (calls().length === 0) {
          <div class="p-8 text-center">
            <svg class="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            <p class="text-gray-500 dark:text-gray-400">No vessel calls found</p>
            <p class="text-sm text-gray-400 dark:text-gray-500 mt-1">Create your first vessel call to get started</p>
            <a routerLink="new" class="btn-primary mt-4 inline-flex">New Vessel Call</a>
          </div>
        } @else {
          <div class="table-container">
            <table class="table">
              <thead>
                <tr>
                  <th>Vessel</th>
                  <th>Shipping Line</th>
                  <th>Requested Window</th>
                  <th>Assigned Berth</th>
                  <th>Assigned Window</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (call of calls(); track call.id) {
                  <tr>
                    <td>
                      <div class="flex items-center gap-3">
                        <img
                          [src]="getShipPhoto(call.vessel.type)"
                          [alt]="call.vessel.name || 'Vessel'"
                          class="w-12 h-8 rounded object-cover border border-[#C5D3DD] dark:border-[#3E5B73] flex-shrink-0"
                        />
                        <div>
                          <a [routerLink]="[call.id]" class="font-medium text-primary-700 dark:text-primary-300 hover:underline">
                            {{ call.vessel.name || 'Unknown Vessel' }}
                          </a>
                          <p class="text-xs text-neutral-500 dark:text-neutral-400 font-mono">{{ call.vessel.imo || '—' }}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="text-sm text-neutral-700 dark:text-neutral-300">{{ call.shippingLine.code || '—' }}</span>
                    </td>
                    <td class="text-sm">
                      <div>{{ formatDateTime(call.requestedETA) }}</div>
                      <div class="text-gray-500 dark:text-gray-400">{{ formatDateTime(call.requestedETD) }}</div>
                    </td>
                    <td>
                      @if (call.assignedBerth) {
                        <span class="badge badge-info">{{ call.assignedBerth.code }}</span>
                      } @else {
                        <span class="text-gray-400 dark:text-gray-500 text-sm">—</span>
                      }
                    </td>
                    <td class="text-sm">
                      @if (call.assignedWindow) {
                        <div>{{ formatDateTime(call.assignedWindow.start) }}</div>
                        <div class="text-gray-500 dark:text-gray-400">{{ formatDateTime(call.assignedWindow.end) }}</div>
                      } @else {
                        <span class="text-gray-400 dark:text-gray-500">—</span>
                      }
                    </td>
                    <td>
                      <span class="px-2 py-1 text-xs font-medium rounded-full"
                            [class]="getStatusClass(call.status)">
                        {{ call.status }}
                      </span>
                    </td>
                    <td>
                      <span class="px-2 py-0.5 text-xs font-medium rounded"
                            [class]="call.priority >= 4 ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'">
                        P{{ call.priority }}
                      </span>
                    </td>
                    <td>
                      <div class="flex items-center gap-1">
                        <a [routerLink]="[call.id]" class="btn-ghost p-2" title="View">
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </a>
                        @if (canEdit(call)) {
                          <a [routerLink]="[call.id, 'edit']" class="btn-ghost p-2" title="Edit">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </a>
                        }
                        @if (canDelete(call)) {
                          <button
                            (click)="deleteCall(call.id, call.vessel.name)"
                            class="btn-ghost p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                            title="Delete"
                          >
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        }
                        @if (authService.isPortOps() && canAssign(call)) {
                          <button
                            (click)="assignBerth(call.id)"
                            class="btn-ghost p-2 text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-900/30"
                            title="Assign Berth"
                          >
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                            </svg>
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Pagination -->
          @if (totalPages() > 1) {
            <div class="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <p class="text-sm text-gray-500 dark:text-gray-400">
                Showing {{ (page() - 1) * limit() + 1 }} to {{ Math.min(page() * limit(), total()) }} of {{ total() }} calls
              </p>
              <div class="flex items-center gap-2">
                <button
                  (click)="goToPage(page() - 1)"
                  [disabled]="page() === 1"
                  class="btn-secondary px-3 py-1.5 text-sm"
                >
                  Previous
                </button>
                <button
                  (click)="goToPage(page() + 1)"
                  [disabled]="page() === totalPages()"
                  class="btn-secondary px-3 py-1.5 text-sm"
                >
                  Next
                </button>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: [],
})
export class VesselCallListComponent implements OnInit {
  vesselCallService = inject(VesselCallService);
  vesselService = inject(VesselService);
  berthService = inject(BerthService);
  authService = inject(AuthService);
  private router = inject(Router);

  calls = signal<VesselCallWithDetails[]>([]);
  isLoading = signal(false);
  isOptimizing = signal(false);
  total = signal(0);
  page = signal(1);
  limit = signal(20);
  vessels = signal<Vessel[]>([]);
  berths = signal<Berth[]>([]);

  searchControl = new FormControl('');
  statusControl = new FormControl<VesselCallStatus | ''>('');
  berthControl = new FormControl<string>('');
  dateFromControl = new FormControl<string>('');
  dateToControl = new FormControl<string>('');

  statusOptions = signal<VesselCallStatus[]>([
    'REQUESTED', 'CONFIRMED', 'BERTHED', 'DEPARTED', 'CANCELLED'
  ]);
  totalPages = computed(() => Math.ceil(this.total() / this.limit()));
  readonly Math = Math;

  ngOnInit(): void {
    this.loadReferenceData();
    this.setupFilters();
    this.loadCalls();
  }

  hasActiveFilters(): boolean {
    return !!(
      this.searchControl.value ||
      this.statusControl.value ||
      this.berthControl.value ||
      this.dateFromControl.value ||
      this.dateToControl.value
    );
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.statusControl.setValue('');
    this.berthControl.setValue('');
    this.dateFromControl.setValue('');
    this.dateToControl.setValue('');
  }

  private loadReferenceData(): void {
    this.vesselService.getVessels({ limit: 100 }).subscribe({
      next: (res) => this.vessels.set(res.data),
    });

    this.berthService.getBerths({ limit: 100 }).subscribe({
      next: (res) => this.berths.set(res.data),
    });
  }

  private setupFilters(): void {
    const debouncedLoad = () => {
      this.page.set(1);
      this.loadCalls();
    };

    this.searchControl.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
    ).subscribe(debouncedLoad);

    this.statusControl.valueChanges.pipe(
      distinctUntilChanged(),
    ).subscribe(debouncedLoad);

    this.berthControl.valueChanges.pipe(
      distinctUntilChanged(),
    ).subscribe(debouncedLoad);

    this.dateFromControl.valueChanges.pipe(
      distinctUntilChanged(),
    ).subscribe(debouncedLoad);

    this.dateToControl.valueChanges.pipe(
      distinctUntilChanged(),
    ).subscribe(debouncedLoad);
  }

  loadCalls(): void {
    this.isLoading.set(true);
    this.vesselCallService.getVesselCalls({
      page: this.page(),
      limit: this.limit(),
      search: this.searchControl.value || undefined,
      status: this.statusControl.value || undefined,
      berthId: this.berthControl.value || undefined,
      dateFrom: this.dateFromControl.value || undefined,
      dateTo: this.dateToControl.value || undefined,
    }).subscribe({
      next: (res) => {
        this.calls.set(res.data);
        this.total.set(res.total);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        toast.error('Failed to load vessel calls');
      },
    });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.page.set(page);
      this.loadCalls();
    }
  }

  canEdit(call: VesselCall): boolean {
    if (this.authService.isPortOps()) {
      return ['REQUESTED', 'CANCELLED'].includes(call.status);
    }
    return call.status === 'REQUESTED' || call.status === 'CANCELLED';
  }

  canDelete(call: VesselCall): boolean {
    return ['REQUESTED', 'CANCELLED'].includes(call.status);
  }

  canAssign(call: VesselCall): boolean {
    return call.status === 'REQUESTED';
  }

  getStatusClass(status: VesselCallStatus): string {
    const base = 'px-2 py-1 text-xs font-medium rounded-full ';
    switch (status) {
      case 'REQUESTED': return base + 'bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300';
      case 'CONFIRMED': return base + 'bg-primary-200 text-primary-900 dark:bg-primary-700 dark:text-primary-100';
      case 'BERTHED': return base + 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300';
      case 'DEPARTED': return base + 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300';
      case 'CANCELLED': return base + 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      default: return base + 'bg-neutral-100 text-neutral-700';
    }
  }

  formatDateTime(dateString?: string | Date): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async optimizeAll(): Promise<void> {
    this.isOptimizing.set(true);
    try {
      const result = await this.vesselCallService.optimizeAll().toPromise();
      if (!result) return;
      if (result.optimized === 0 && result.failed === 0) {
        toast.info('No pending vessel calls to auto-assign');
      } else if (result.optimized > 0) {
        toast.success(`Auto-assigned ${result.optimized} vessel call${result.optimized === 1 ? '' : 's'}${result.failed > 0 ? `, ${result.failed} could not be assigned` : ''}`);
      } else {
        toast.warning(`Could not auto-assign ${result.failed} vessel call${result.failed === 1 ? '' : 's'}`);
      }
      if (result.conflicts?.length) {
        toast.warning(`${result.conflicts.length} call${result.conflicts.length === 1 ? '' : 's'} had scheduling conflicts`);
      }
      this.loadCalls();
    } catch {
      toast.error('Auto-assign optimization failed');
    } finally {
      this.isOptimizing.set(false);
    }
  }

  assignBerth(callId: string): void {
    this.router.navigate(['/vessel-calls', callId, 'assign']);
  }

  deleteCall(id: string, vesselName?: string): void {
    if (confirm(`Delete vessel call for "${vesselName || 'this vessel'}"?`)) {
      this.vesselCallService.deleteVesselCall(id).subscribe({
        next: () => {
          toast.success('Vessel call deleted');
          this.loadCalls();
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

  getShipPhoto(type?: string | null): string {
    return getShipMedia(type).src;
  }
}