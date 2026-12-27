import { Component, signal, computed, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { VesselService } from '../vessel.service';
import { Vessel } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { getShipMedia } from '../../../shared/utils/ship-media.util';

@Component({
  selector: 'app-vessel-detail',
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
        } @else if (vessel()) {
          <!-- Breadcrumb -->
          <div class="mb-4">
            <a routerLink="/vessels" class="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 dark:text-primary-300 hover:underline">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Back to Vessels
            </a>
          </div>

          <!-- Hero Image Card -->
          <div class="card overflow-hidden mb-5">
            <div class="relative h-52 sm:h-64 bg-neutral-900">
              <img
                [src]="shipMedia().src"
                [alt]="shipMedia().alt"
                class="w-full h-full object-cover opacity-70"
                (error)="onImgError($event)"
              />
              <!-- Gradient overlay -->
              <div class="absolute inset-0 bg-gradient-to-t from-neutral-900/90 via-neutral-900/40 to-transparent"></div>
              <!-- Vessel name + meta overlaid on image -->
              <div class="absolute bottom-0 left-0 right-0 p-5">
                <div class="flex items-end justify-between gap-4">
                  <div>
                    <span class="badge badge-info mb-2 text-xs">{{ shipMedia().label }}</span>
                    <h1 class="text-2xl lg:text-3xl font-bold text-white leading-tight">{{ vessel()!.name }}</h1>
                    <p class="text-sm text-neutral-300 mt-1 font-mono">IMO {{ vessel()!.imo }}</p>
                  </div>
                  <div class="flex gap-2 flex-shrink-0">
                    <a [routerLink]="['edit']" class="btn btn-secondary text-sm">
                      <svg class="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Edit
                    </a>
                    <button (click)="deleteVessel()" class="btn-danger text-sm">
                      <svg class="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Info row -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
            <div class="card p-5">
              <p class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-1">Vessel Type</p>
              <p class="text-lg font-bold text-neutral-900 dark:text-neutral-100">{{ formatVesselType(vessel()!.type) }}</p>
            </div>
            <div class="card p-5">
              <p class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-1">Operator</p>
              <p class="text-lg font-bold text-neutral-900 dark:text-neutral-100">{{ vessel()!.operator?.code || '—' }}</p>
              @if (vessel()!.operator?.name) {
                <p class="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">{{ vessel()!.operator!.name }}</p>
              }
            </div>
            <div class="card p-5">
              <p class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-1">Status</p>
              <p class="text-lg font-bold text-success-600 dark:text-success-400">Active</p>
              <p class="text-sm text-neutral-400 dark:text-neutral-500 mt-0.5">In registry</p>
            </div>
          </div>

          <!-- Dimensions -->
          <div class="card p-6 mb-5">
            <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100 uppercase tracking-wide mb-4 flex items-center gap-2">
              <svg class="w-4 h-4 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
              Dimensions
            </h3>
            <div class="grid grid-cols-3 gap-4">
              <div class="text-center p-5 rounded-xl bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/40">
                <p class="text-4xl font-black text-neutral-900 dark:text-neutral-100 tracking-tight">{{ vessel()!.loa }}</p>
                <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 uppercase tracking-widest font-medium">Length Overall (m)</p>
              </div>
              <div class="text-center p-5 rounded-xl bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/40">
                <p class="text-4xl font-black text-neutral-900 dark:text-neutral-100 tracking-tight">{{ vessel()!.beam }}</p>
                <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 uppercase tracking-widest font-medium">Beam (m)</p>
              </div>
              <div class="text-center p-5 rounded-xl bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/40">
                <p class="text-4xl font-black text-neutral-900 dark:text-neutral-100 tracking-tight">{{ vessel()!.draft }}</p>
                <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 uppercase tracking-widest font-medium">Max Draft (m)</p>
              </div>
            </div>
          </div>

          <!-- Compatible Berths -->
          <div class="card p-6">
            <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100 uppercase tracking-wide mb-1 flex items-center gap-2">
              <svg class="w-4 h-4 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" />
              </svg>
              Compatible Berths
            </h3>
            <p class="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
              Berths that can accommodate this vessel (LOA ≤ {{ vessel()!.loa }}m, Draft ≤ {{ vessel()!.draft }}m)
            </p>
            @if (compatibleBerths().length === 0) {
              <p class="text-sm text-neutral-500 dark:text-neutral-400 py-4 text-center">No compatible berths found</p>
            } @else {
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                @for (berth of compatibleBerths(); track berth.id) {
                  <a
                    [routerLink]="['/berths', berth.id]"
                    class="p-3 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                  >
                    <p class="font-semibold text-sm text-neutral-900 dark:text-neutral-100">{{ berth.code }} — {{ berth.name }}</p>
                    <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{{ berth.length }}m · Draft {{ berth.maxDraft }}m · {{ berth.craneProfile }}</p>
                  </a>
                }
              </div>
            }
          </div>

        } @else {
          <div class="card p-12 text-center">
            <svg class="w-12 h-12 mx-auto text-neutral-300 dark:text-neutral-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <p class="text-neutral-500 dark:text-neutral-400">Vessel not found</p>
            <a routerLink="/vessels" class="btn-primary mt-4 inline-flex">Back to Vessels</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [],
})
export class VesselDetailComponent implements OnInit {
  vesselService = inject(VesselService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  vessel = signal<Vessel | null>(null);
  isLoading = signal(true);
  compatibleBerths = signal<any[]>([]);

  shipMedia = computed(() => getShipMedia(this.vessel()?.type));

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.loadVessel(id);
      }
    });
  }

  private loadVessel(id: string): void {
    this.isLoading.set(true);
    this.vesselService.getVessel(id).subscribe({
      next: (res) => {
        this.vessel.set(res.data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        toast.error('Failed to load vessel');
      },
    });
  }

  formatVesselType(type: string): string {
    return type
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = 'assets/images/ships/container-ship.jpg';
  }

  deleteVessel(): void {
    const v = this.vessel();
    if (v && confirm(`Delete vessel "${v.name}"? This action cannot be undone.`)) {
      this.vesselService.deleteVessel(v.id).subscribe({
        next: () => {
          toast.success('Vessel deleted');
          this.router.navigate(['/vessels']);
        },
        error: () => toast.error('Failed to delete vessel'),
      });
    }
  }
}
