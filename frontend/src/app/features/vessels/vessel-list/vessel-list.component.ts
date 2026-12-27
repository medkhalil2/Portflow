import { Component, signal, computed, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { VesselService } from '../vessel.service';
import { Vessel, VesselType } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { getShipMedia } from '../../../shared/utils/ship-media.util';

@Component({
  selector: 'app-vessel-list',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  template: `
    <div class="p-4 lg:p-6 space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-100">Vessels</h1>
          <p class="text-neutral-500 dark:text-neutral-400 mt-1 text-sm">{{ total() }} vessel{{ total() === 1 ? '' : 's' }} in the registry</p>
        </div>
        <a routerLink="new" class="btn-primary inline-flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          New Vessel
        </a>
      </div>

      <!-- Search & Filters -->
      <div class="card p-4">
        <div class="flex flex-col sm:flex-row gap-3">
          <div class="flex-1 relative">
            <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              [formControl]="searchControl"
              placeholder="Search by name or IMO…"
              class="input pl-9 text-sm"
            />
          </div>
          <select [formControl]="typeControl" class="input w-auto text-sm">
            <option value="">All Types</option>
            @for (type of vesselTypes(); track type) {
              <option [value]="type">{{ formatVesselType(type) }}</option>
            }
          </select>
          @if (hasActiveFilters()) {
            <button type="button" (click)="clearFilters()" class="btn btn-secondary text-sm whitespace-nowrap">
              Clear filters
            </button>
          }
        </div>
      </div>

      <!-- Loading -->
      @if (isLoading()) {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          @for (i of [1,2,3,4,5,6,7,8]; track i) {
            <div class="card overflow-hidden animate-pulse">
              <div class="h-36 bg-neutral-200 dark:bg-neutral-700"></div>
              <div class="p-4 space-y-2">
                <div class="h-4 bg-neutral-200 dark:bg-neutral-700 rounded w-3/4"></div>
                <div class="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-1/2"></div>
                <div class="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-2/3"></div>
              </div>
            </div>
          }
        </div>

      <!-- Empty state -->
      } @else if (vessels().length === 0) {
        <div class="card p-12 text-center">
          <svg class="w-14 h-14 mx-auto text-neutral-300 dark:text-neutral-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          </svg>
          <p class="text-neutral-700 dark:text-neutral-300 font-medium">No vessels found</p>
          <p class="text-sm text-neutral-400 dark:text-neutral-500 mt-1">
            {{ hasActiveFilters() ? 'Try a different search or filter.' : 'Get started by adding a new vessel.' }}
          </p>
          @if (!hasActiveFilters()) {
            <a routerLink="new" class="btn-primary mt-5 inline-flex items-center gap-2">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
              Add Vessel
            </a>
          }
        </div>

      <!-- Card grid -->
      } @else {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          @for (vessel of vessels(); track vessel.id) {
            <div class="card overflow-hidden group flex flex-col">
              <!-- Ship photo -->
              <div class="relative h-36 overflow-hidden bg-neutral-900">
                <img
                  [src]="getShipPhoto(vessel.type)"
                  [alt]="vessel.name"
                  class="w-full h-full object-cover opacity-75 group-hover:opacity-90 group-hover:scale-105 transition-all duration-500"
                  loading="lazy"
                  (error)="onImgError($event)"
                />
                <!-- IMO badge -->
                <span class="absolute top-2 right-2 font-mono text-xs bg-black/60 text-neutral-200 px-2 py-0.5 rounded backdrop-blur-sm">
                  IMO {{ vessel.imo }}
                </span>
                <!-- Type badge bottom-left -->
                <span class="absolute bottom-2 left-2 badge badge-info text-xs">
                  {{ formatVesselType(vessel.type) }}
                </span>
              </div>

              <!-- Card body -->
              <div class="p-4 flex flex-col flex-1">
                <a [routerLink]="[vessel.id]" class="font-semibold text-neutral-900 dark:text-neutral-100 hover:underline truncate block leading-snug">
                  {{ vessel.name }}
                </a>
                @if (vessel.operator?.name || vessel.operator?.code) {
                  <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                    {{ vessel.operator?.name || vessel.operator?.code }}
                  </p>
                }

                <!-- Dimensions -->
                <div class="mt-3 grid grid-cols-3 gap-1 text-center">
                  <div class="bg-neutral-100 dark:bg-neutral-800 rounded p-1.5">
                    <p class="text-sm font-bold text-neutral-800 dark:text-neutral-200 leading-none">{{ vessel.loa }}<span class="text-xs font-normal text-neutral-400">m</span></p>
                    <p class="text-[10px] text-neutral-400 mt-0.5 uppercase tracking-wide">LOA</p>
                  </div>
                  <div class="bg-neutral-100 dark:bg-neutral-800 rounded p-1.5">
                    <p class="text-sm font-bold text-neutral-800 dark:text-neutral-200 leading-none">{{ vessel.beam }}<span class="text-xs font-normal text-neutral-400">m</span></p>
                    <p class="text-[10px] text-neutral-400 mt-0.5 uppercase tracking-wide">Beam</p>
                  </div>
                  <div class="bg-neutral-100 dark:bg-neutral-800 rounded p-1.5">
                    <p class="text-sm font-bold text-neutral-800 dark:text-neutral-200 leading-none">{{ vessel.draft }}<span class="text-xs font-normal text-neutral-400">m</span></p>
                    <p class="text-[10px] text-neutral-400 mt-0.5 uppercase tracking-wide">Draft</p>
                  </div>
                </div>

                <!-- Actions -->
                <div class="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                  <a [routerLink]="[vessel.id]" class="text-xs font-medium text-primary-700 dark:text-primary-300 hover:underline inline-flex items-center gap-1">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    Details
                  </a>
                  <div class="flex items-center gap-1">
                    <a [routerLink]="[vessel.id, 'edit']" class="btn-ghost p-1.5 rounded" title="Edit">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </a>
                    <button
                      (click)="deleteVessel(vessel.id, vessel.name)"
                      class="btn-ghost p-1.5 rounded text-danger-600 hover:bg-danger-50 dark:hover:bg-danger-900/30"
                      title="Delete"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }
        </div>

        <!-- Pagination -->
        @if (totalPages() > 1) {
          <div class="flex items-center justify-between pt-2">
            <p class="text-sm text-neutral-500 dark:text-neutral-400">
              Showing {{ (page() - 1) * limit() + 1 }}–{{ Math.min(page() * limit(), total()) }} of {{ total() }}
            </p>
            <div class="flex items-center gap-2">
              <button
                (click)="goToPage(page() - 1)"
                [disabled]="page() === 1"
                class="btn-secondary px-3 py-1.5 text-sm"
              >
                ← Previous
              </button>
              <button
                (click)="goToPage(page() + 1)"
                [disabled]="page() === totalPages()"
                class="btn-secondary px-3 py-1.5 text-sm"
              >
                Next →
              </button>
            </div>
          </div>
        }
      }
    </div>
  `,
  styles: [],
})
export class VesselListComponent implements OnInit {
  vesselService = inject(VesselService);
  private router = inject(Router);

  vessels = signal<Vessel[]>([]);
  isLoading = signal(false);
  total = signal(0);
  page = signal(1);
  limit = signal(20);
  vesselTypes = signal<VesselType[]>([]);

  searchControl = new FormControl('');
  typeControl = new FormControl<VesselType | ''>('');

  totalPages = computed(() => Math.ceil(this.total() / this.limit()));
  readonly Math = Math;

  ngOnInit(): void {
    this.loadVesselTypes();
    this.setupSearch();
    this.loadVessels();
  }

  private loadVesselTypes(): void {
    this.vesselService.getVesselTypes().subscribe({
      next: (res) => this.vesselTypes.set(res.data),
      error: () => { },
    });
  }

  private setupSearch(): void {
    this.searchControl.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
    ).subscribe(() => {
      this.page.set(1);
      this.loadVessels();
    });

    this.typeControl.valueChanges.pipe(
      distinctUntilChanged(),
    ).subscribe(() => {
      this.page.set(1);
      this.loadVessels();
    });
  }

  loadVessels(): void {
    this.isLoading.set(true);
    this.vesselService.getVessels({
      page: this.page(),
      limit: this.limit(),
      search: this.searchControl.value || undefined,
      type: this.typeControl.value || undefined,
    }).subscribe({
      next: (res) => {
        this.vessels.set(res.data);
        this.total.set(res.total);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        toast.error('Failed to load vessels');
      },
    });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.page.set(page);
      this.loadVessels();
    }
  }

  hasActiveFilters(): boolean {
    return !!(this.searchControl.value || this.typeControl.value);
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.typeControl.setValue('');
  }

  formatVesselType(type: string): string {
    return type
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  getShipPhoto(type: string): string {
    return getShipMedia(type).src;
  }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = 'assets/images/ships/container-ship.jpg';
  }

  deleteVessel(id: string, name: string): void {
    if (confirm(`Delete vessel "${name}"? This action cannot be undone.`)) {
      this.vesselService.deleteVessel(id).subscribe({
        next: () => {
          toast.success('Vessel deleted');
          this.loadVessels();
        },
        error: () => toast.error('Failed to delete vessel'),
      });
    }
  }
}
