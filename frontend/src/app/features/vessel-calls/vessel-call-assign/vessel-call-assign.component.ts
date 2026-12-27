import { Component, signal, computed, OnInit, inject, viewChild} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { VesselCall, VesselCallWithDetails, VesselCallStatus, Berth, BerthStatus } from '@port-management/shared';
import { VesselCallService } from '../vessel-call.service';
import { BerthService } from '../../berths/berth.service';
import { toast } from 'ngx-sonner';
import { CanComponentDeactivate } from '../../../core/guards/unsaved-changes.guard';
import { FormErrorSummaryComponent, FieldLabelMap } from '../../../shared/components/form-error-summary/form-error-summary.component';
import { BerthLanesComponent, BerthLane, BerthBooking, LanePick } from '../../../shared/components/berth-lanes/berth-lanes.component';
import { forkJoin, of, map, catchError } from 'rxjs';

const CARD_BG = 'bg-white dark:bg-neutral-900';
const CARD_BORDER = 'border-neutral-200 dark:border-neutral-700';
const CARD_HOVER = 'hover:border-amber-300/50 dark:hover:border-amber-600/30';
const TEXT_PRIMARY = 'text-neutral-900 dark:text-neutral-100';
const TEXT_SECONDARY = 'text-neutral-500 dark:text-neutral-400';
const TEXT_MUTED = 'text-neutral-400 dark:text-neutral-500';
const ACCENT = 'text-amber-600 dark:text-amber-400';
const ACCENT_BG = 'bg-amber-100 dark:bg-amber-900/40';
const ACCENT_DOT = 'w-1.5 h-1.5 rounded-full bg-amber-500';
const INPUT_BG = 'bg-white dark:bg-neutral-800';
const INPUT_BORDER = 'border-neutral-300 dark:border-neutral-600';
const INPUT_FOCUS = 'focus:ring-2 focus:ring-amber-500 focus:border-transparent';
const SELECT_OPTION_BG = 'bg-white dark:bg-neutral-800';
const WARNING_BG = 'bg-amber-50 dark:bg-amber-900/30';
const WARNING_BORDER = 'border-amber-200 dark:border-amber-800';
const WARNING_TEXT = 'text-amber-800 dark:text-amber-200';
const ERROR_BG = 'bg-red-50 dark:bg-red-900/30';
const ERROR_BORDER = 'border-red-200 dark:border-red-800';
const ERROR_TEXT = 'text-red-700 dark:text-red-300';
const SUCCESS_BG = 'bg-emerald-50 dark:bg-emerald-900/30';
const SUCCESS_BORDER = 'border-emerald-200 dark:border-emerald-800';
const SUCCESS_TEXT = 'text-emerald-700 dark:text-emerald-200';
const ICON_BG = 'bg-neutral-100 dark:bg-neutral-800';
const ICON_TEXT = 'text-neutral-600 dark:text-neutral-400';
const LIVE_RING = 'ring-2 ring-amber-500/50';

/** Formats a date as `YYYY-MM-DDTHH:mm` in local time, for datetime-local inputs. */
function toLocalInputValue(value: string | Date): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parses a datetime-local value; null while the field is empty or half-typed. */
function parseInput(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

@Component({
  selector: 'app-vessel-call-assign',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, FormErrorSummaryComponent, BerthLanesComponent],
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
          <!-- Header -->
          <div class="mb-6 flex items-center justify-between">
            <div>
              <h1 class="text-xl lg:text-2xl font-semibold text-neutral-900 dark:text-neutral-50">Assign Berth</h1>
              <p class="text-neutral-600 dark:text-primary-200 mt-0.5">{{ call()!.vessel.name }} ({{ call()!.vessel.imo }})</p>
            </div>
            <a [routerLink]="['/vessel-calls', call()!.id]" class="btn btn-secondary">
              <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Back
            </a>
          </div>

          <!-- Call Summary -->
          <div class="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-4 mb-6">
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Requested ETA</p>
                <p class="font-medium">{{ formatDateTime(call()!.requestedETA) }}</p>
              </div>
              <div>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Requested ETD</p>
                <p class="font-medium">{{ formatDateTime(call()!.requestedETD) }}</p>
              </div>
              <div>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Tide Window</p>
                <p class="text-sm">{{ formatDateTime(call()!.tideWindow.earliest || call()!.tideWindow.start) }} - {{ formatDateTime(call()!.tideWindow.latest || call()!.tideWindow.end) }}</p>
              </div>
              <div>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Vessel Dimensions</p>
                <p class="font-medium">{{ call()!.vessel.loa }}m × {{ call()!.vessel.beam }}m × {{ call()!.vessel.draft }}m</p>
              </div>
            </div>
          </div>

          <!-- Suggestion -->
          @if (suggestion()) {
            <div class="rounded-xl border border-primary-200 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/40 p-4 mb-6">
              <div class="flex items-start justify-between">
                <div>
                  <p class="font-medium text-primary-900 dark:text-primary-100">Recommended Berth Available</p>
                  @if (suggestion()!.feasible) {
                    <p class="text-sm text-primary-700 dark:text-primary-200 mt-1">
                      Recommended: <strong>{{ suggestionBerth()?.code }}</strong> ({{ suggestionBerth()?.name }})
                      from {{ formatDateTime(suggestion()!.assignedWindow?.start) }} to {{ formatDateTime(suggestion()!.assignedWindow?.end) }}
                    </p>
                    <button
                      (click)="applySuggestion()"
                      class="btn btn-primary mt-2 text-sm"
                    >
                      Apply Suggestion
                    </button>
                  } @else {
                    <p class="text-sm text-primary-700 dark:text-primary-200 mt-1">{{ suggestion()!.reason }}</p>
                  }
                </div>
                <button (click)="suggestion.set(null)" class="btn-ghost p-1">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          }

          <!-- Assignment Form -->
          <form [formGroup]="assignForm" (ngSubmit)="onSubmit()" class="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-6 space-y-6" #formRef="ngForm">
            <!-- Announced on failed submit, with a link to each invalid field. -->
            <app-form-error-summary
              #errorSummary
              [form]="assignForm"
              [submitted]="submitFailed()"
              [labels]="fieldLabels"
            />

            <fieldset>
              <legend class="text-base font-medium text-neutral-900 dark:text-neutral-100 mb-4">Berth Assignment</legend>

              <div>
                <label for="berthId" class="label">Select Berth <span class="text-red-500">*</span></label>
                <select
                  id="berthId"
                  formControlName="berthId"
                  class="input"
                  [class.input-error]="berthId.invalid && (berthId.dirty || berthId.touched)"
                    [attr.aria-invalid]="berthId.invalid && (berthId.dirty || berthId.touched) ? true : null"
                    [attr.aria-describedby]="berthId.invalid && (berthId.dirty || berthId.touched) ? 'berthId-error' : null"
                >
                  <option value="">Select a berth</option>
                  @for (berth of compatibleBerths(); track berth.id) {
                    <option [value]="berth.id">
                      {{ berth.code }} - {{ berth.name }} ({{ berth.length }}m × {{ berth.maxDraft }}m draft • {{ berth.craneProfile }})
                    </option>
                  }
                </select>
                @if (berthId.invalid && (berthId.dirty || berthId.touched)) {
                  <p class="error-text" id="berthId-error">Please select a berth</p>
                }
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div>
                  <label for="windowStart" class="label">Window Start <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    [attr.min]="tideMin()"
                    [attr.max]="tideMax()"
                    id="windowStart"
                    formControlName="windowStart"
                    class="input"
                    [class.input-error]="windowStart.invalid && (windowStart.dirty || windowStart.touched)"
                    [attr.aria-invalid]="windowStart.invalid && (windowStart.dirty || windowStart.touched) ? true : null"
                    [attr.aria-describedby]="windowStart.invalid && (windowStart.dirty || windowStart.touched) ? 'windowStart-error' : null"
                  />
                  @if (windowStart.invalid && (windowStart.dirty || windowStart.touched)) {
                    <p class="error-text" id="windowStart-error">Window start is required</p>
                  }
                </div>

                <div>
                  <label for="windowEnd" class="label">Window End <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    [attr.min]="tideMin()"
                    [attr.max]="tideMax()"
                    id="windowEnd"
                    formControlName="windowEnd"
                    class="input"
                    [class.input-error]="windowEnd.invalid && (windowEnd.dirty || windowEnd.touched)"
                    [attr.aria-invalid]="windowEnd.invalid && (windowEnd.dirty || windowEnd.touched) ? true : null"
                    [attr.aria-describedby]="windowEnd.invalid && (windowEnd.dirty || windowEnd.touched) ? 'windowEnd-error' : null"
                  />
                  @if (windowEnd.invalid && (windowEnd.dirty || windowEnd.touched)) {
                    <p class="error-text" id="windowEnd-error">Window end is required</p>
                  }
                </div>
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" class="btn btn-secondary text-sm" (click)="useRequestedTimes()">Use requested times</button>
                @if (durationLabel()) {
                  <p class="text-sm text-neutral-600 dark:text-neutral-300">Stay: <strong>{{ durationLabel() }}</strong></p>
                }
                <p class="text-xs text-neutral-500 dark:text-neutral-400">Changing the start moves the end with it; edit the end to change the stay.</p>
              </div>

              @if (tide()) {
                <div class="mt-4">
                  <app-berth-lanes
                    [tideStart]="tide()!.start"
                    [tideEnd]="tide()!.end"
                    [lanes]="lanes()"
                    [selBerthId]="selectedBerth()?.id ?? null"
                    [selStart]="range().start"
                    [selEnd]="range().end"
                    [best]="best()"
                    [vesselName]="call()!.vessel.name"
                    [loading]="bookingsLoading()"
                    (picked)="onLanePicked($event)"
                    (nudged)="nudgeWindow($event)"
                  />
                </div>
              }

              <!-- Berth Preview -->
              @if (selectedBerth()) {
                <div class="mt-4 p-4 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/50">
                  <h4 class="font-medium text-neutral-900 dark:text-neutral-100 mb-2">Selected Berth Details</h4>
                  <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p class="text-neutral-500 dark:text-neutral-400">Length</p>
                      <p class="font-medium">{{ selectedBerth()!.length }}m</p>
                    </div>
                    <div>
                      <p class="text-neutral-500 dark:text-neutral-400">Max Draft</p>
                      <p class="font-medium">{{ selectedBerth()!.maxDraft }}m</p>
                    </div>
                    <div>
                      <p class="text-neutral-500 dark:text-neutral-400">Crane</p>
                      <p class="font-medium">{{ selectedBerth()!.craneProfile }}</p>
                    </div>
                    <div>
                      <p class="text-neutral-500 dark:text-neutral-400">Status</p>
                      <p class="font-medium">{{ selectedBerth()!.status }}</p>
                    </div>
                  </div>
                  @if (selectedBerth()!.currentCall) {
                    <div class="mt-2 p-2 rounded bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800">
                      <p class="text-xs text-amber-800 dark:text-amber-200">
                        ⚠ Currently occupied by {{ selectedBerth()!.currentCall.vesselName }} until {{ formatTime(selectedBerth()!.currentCall.assignedWindow?.end) }}
                      </p>
                    </div>
                  }
                </div>
              }
            </fieldset>

            <!-- Validation Warnings -->
            @if (validationWarnings().length > 0) {
              <div class="p-3 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30">
                <p class="font-medium text-amber-800 dark:text-amber-200 mb-1.5">⚠ Validation Warnings</p>
                <ul class="text-sm text-amber-700 dark:text-amber-300 space-y-0.5">
                  @for (warning of validationWarnings(); track warning) {
                    <li>• {{ warning }}</li>
                  }
                </ul>
              </div>
            }

            <!-- Error message -->
            @if (errorMessage()) {
              <div class="p-3 rounded border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30">
                <p class="text-sm text-red-700 dark:text-red-300">{{ errorMessage() }}</p>
              </div>
            }

            <!-- Actions -->
            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 pt-4 border-t border-neutral-200 dark:border-neutral-700">
              <a [routerLink]="['/vessel-calls', call()!.id]" class="btn-secondary">Cancel</a>
              <button
                type="submit"
                [disabled]="assignForm.invalid || isSubmitting()"
                class="btn-primary"
              >
                @if (isSubmitting()) {
                  <span class="flex items-center justify-center gap-2">
                    <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Assigning...
                  </span>
                } @else {
                  Assign Berth
                }
              </button>
            </div>
          </form>
        } @else {
          <div class="p-8 text-center">
            <svg class="w-10 h-10 mx-auto text-neutral-300 dark:text-neutral-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            <p class="text-neutral-500 dark:text-neutral-400">Vessel call not found</p>
            <a routerLink="/vessel-calls" class="btn-primary mt-3 inline-flex">Back to Vessel Calls</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [],
})
export class VesselCallAssignComponent implements OnInit, CanComponentDeactivate {
  vesselCallService = inject(VesselCallService);
  berthService = inject(BerthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  call = signal<VesselCallWithDetails | null>(null);
  isLoading = signal(true);
  isSubmitting = signal(false);
  /** True once a submit has been rejected, so the summary can appear. */
  submitFailed = signal(false);

  private errorSummary = viewChild<FormErrorSummaryComponent>('errorSummary');

  /** Control name -> the label a person reads beside that field. */
  readonly fieldLabels: FieldLabelMap = {
    berthId: 'Berth',
    windowStart: 'Window start',
    windowEnd: 'Window end',
  };
  errorMessage = signal<string | null>(null);
  suggestion = signal<any>(null);
  compatibleBerths = signal<Berth[]>([]);
  allBerths = signal<Berth[]>([]);
  selectedBerth = signal<Berth | null>(null);
  validationWarnings = signal<string[]>([]);
  bookingsByBerth = signal<Record<string, BerthBooking[]>>({});
  bookingsLoading = signal(false);

  /** One lane per berth; berths the vessel can't use stay on the board with the reason. */
  lanes = computed<BerthLane[]>(() => {
    const vessel = this.call()?.vessel;
    const bookings = this.bookingsByBerth();
    return this.allBerths().map((b) => {
      const reason = vessel ? this.misfit(b, vessel) : null;
      return {
        id: b.id,
        code: b.code,
        name: b.name,
        spec: `${b.length} m · ${b.maxDraft} m · ${b.craneProfile}`,
        fits: !reason,
        reason: reason ?? undefined,
        bookings: bookings[b.id] ?? [],
      };
    });
  });

  best = computed(() => {
    const s = this.suggestion();
    if (!s?.feasible || !s.assignedBerthId || !s.assignedWindow) return null;
    return { berthId: s.assignedBerthId as string, start: new Date(s.assignedWindow.start), end: new Date(s.assignedWindow.end) };
  });
  /** The window as Dates, mirrored from the form so the timeline can follow it. */
  range = signal<{ start: Date | null; end: Date | null }>({ start: null, end: null });
  /** Length of the booking; kept when the start moves so only one date needs editing. */
  private durationMs = 0;

  tide = computed(() => {
    const c = this.call();
    if (!c) return null;
    const start = new Date(c.tideWindow.earliest || c.tideWindow.start!);
    const end = new Date(c.tideWindow.latest || c.tideWindow.end!);
    return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ? null : { start, end };
  });
  /** Bounds for the native pickers, so days outside the tide window cannot be chosen. */
  tideMin = computed(() => (this.tide() ? toLocalInputValue(this.tide()!.start) : null));
  tideMax = computed(() => (this.tide() ? toLocalInputValue(this.tide()!.end) : null));

  durationLabel = computed(() => {
    const { start, end } = this.range();
    if (!start || !end || end <= start) return null;
    const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const mins = minutes % 60;
    return [days && `${days}d`, hours && `${hours}h`, mins && `${mins}m`].filter(Boolean).join(' ');
  });

  assignForm: FormGroup = this.fb.group({
    berthId: ['', [Validators.required]],
    windowStart: ['', [Validators.required]],
    windowEnd: ['', [Validators.required]],
  });

  get berthId() { return this.assignForm.get('berthId')!; }
  get windowStart() { return this.assignForm.get('windowStart')!; }
  get windowEnd() { return this.assignForm.get('windowEnd')!; }

  ngOnInit(): void {
    this.berthId.valueChanges.subscribe((berthId) => {
      if (berthId) {
        const berth = this.compatibleBerths().find((b) => b.id === berthId);
        this.selectedBerth.set(berth || null);
        this.validateAssignment();
      } else {
        this.selectedBerth.set(null);
        this.validationWarnings.set([]);
      }
    });

    // Moving the start carries the end with it, so the booking keeps its length.
    this.windowStart.valueChanges.subscribe(() => {
      const start = parseInput(this.windowStart.value);
      if (start && this.durationMs > 0) {
        this.windowEnd.setValue(toLocalInputValue(new Date(start.getTime() + this.durationMs)), { emitEvent: false });
      }
      this.syncRange();
    });
    // Editing the end is how the length itself is changed.
    this.windowEnd.valueChanges.subscribe(() => {
      const start = parseInput(this.windowStart.value);
      const end = parseInput(this.windowEnd.value);
      if (start && end && end > start) this.durationMs = end.getTime() - start.getTime();
      this.syncRange();
    });

    this.loadCall();
  }

  private loadCall(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.isLoading.set(true);
        this.vesselCallService.getVesselCall(id).subscribe({
          next: (res) => {
            this.call.set(res.data);
            this.isLoading.set(false);
            this.useRequestedTimes(false);
            this.loadCompatibleBerths();
            this.getSuggestion();
          },
          error: () => {
            this.isLoading.set(false);
            toast.error('Failed to load vessel call');
          },
        });
      }
    });
  }

  /** Why this berth cannot take the vessel, or null when it can. */
  private misfit(berth: Berth, vessel: VesselCallWithDetails['vessel']): string | null {
    if (berth.status === 'MAINTENANCE') return 'Under maintenance';
    if (vessel.loa > berth.length) return `Too short for a ${vessel.loa} m vessel`;
    if (vessel.draft > berth.maxDraft) return `Too shallow for ${vessel.draft} m draft`;
    if (vessel.type === 'CONTAINER' && berth.craneProfile !== 'GANTRY') return 'Container vessels need a gantry crane';
    return null;
  }

  private loadCompatibleBerths(): void {
    const call = this.call();
    if (!call) return;

    const vessel = call.vessel;
    if (!vessel) return;

    this.berthService.getBerths({ limit: 50 }).subscribe({
      next: (res) => {
        this.allBerths.set(res.data);
        const compatible = res.data.filter((berth) => !this.misfit(berth, vessel));
        this.compatibleBerths.set(compatible);
        const currentBerthId = this.berthId.value;
        if (currentBerthId) {
          this.selectedBerth.set(compatible.find((b) => b.id === currentBerthId) || null);
          this.validateAssignment();
        }
        this.loadAllBookings(compatible);
      },
    });
  }

  private getSuggestion(): void {
    const call = this.call();
    if (!call) return;

    this.vesselCallService.suggestAllocation(call.id).subscribe({
      next: (res) => this.suggestion.set(res),
      error: () => {},
    });
  }

  suggestionBerth = computed(() => {
    const s = this.suggestion();
    if (!s?.assignedBerthId) return null;
    return this.compatibleBerths().find((b) => b.id === s.assignedBerthId) || null;
  });

  canDeactivate(): boolean {
    // See berth-form: the old `pristine || !isSubmitting()` always permitted
    // navigation away from a dirty form, so changes were silently discarded.
    if (this.assignForm.pristine || this.isSubmitting()) return true;
    return confirm('You have unsaved changes. Leave this page and discard them?');
  }

  applySuggestion(): void {
    const s = this.suggestion();
    const c = this.call();
    if (!s || !c || !s.feasible || !s.assignedBerthId || !s.assignedWindow) return;

    this.assignForm.patchValue({ berthId: s.assignedBerthId });
    const start = new Date(s.assignedWindow.start);
    this.setWindow(start, new Date(s.assignedWindow.end).getTime() - start.getTime());
  }

  /** Resets the window to what the agent asked for (ETA → ETD), kept inside the tide window. */
  useRequestedTimes(markDirty = true): void {
    const c = this.call();
    const tide = this.tide();
    if (!c) return;
    const eta = new Date(c.requestedETA);
    const duration = new Date(c.requestedETD).getTime() - eta.getTime();
    if (!(duration > 0)) return;
    this.setWindow(tide && eta < tide.start ? tide.start : eta, duration, markDirty);
  }

  /** A start proposed by the timeline: the window keeps its length and is pulled inside the tide window. */
  pickStart(proposed: Date): void {
    const tide = this.tide();
    const duration = this.durationMs || this.requestedDurationMs() || 4 * 60 * 60 * 1000;
    let start = proposed;
    if (tide) {
      if (start.getTime() + duration > tide.end.getTime()) start = new Date(tide.end.getTime() - duration);
      if (start < tide.start) start = tide.start;
    }
    this.setWindow(start, duration);
  }

  /**
   * Sets both ends of the window at once. `datetime-local` expects local wall
   * time, so values go through toLocalInputValue (toISOString() is UTC and would
   * shift the window by the viewer's offset).
   */
  private setWindow(start: Date, durationMs: number, markDirty = true): void {
    this.durationMs = durationMs;
    this.assignForm.patchValue(
      {
        windowStart: toLocalInputValue(start),
        windowEnd: toLocalInputValue(new Date(start.getTime() + durationMs)),
      },
      { emitEvent: false }
    );
    if (markDirty) this.assignForm.markAsDirty();
    this.syncRange();
  }

  private requestedDurationMs(): number {
    const c = this.call();
    return c ? new Date(c.requestedETD).getTime() - new Date(c.requestedETA).getTime() : 0;
  }

  private syncRange(): void {
    this.range.set({ start: parseInput(this.windowStart.value), end: parseInput(this.windowEnd.value) });
    this.validateAssignment();
  }

  /** Loads the confirmed/berthed bookings of every berth the vessel fits, for the lanes board. */
  private loadAllBookings(berths: Berth[]): void {
    const call = this.call();
    const tide = this.tide();
    if (!call || !tide || berths.length === 0) return;

    let failed = false;
    this.bookingsLoading.set(true);
    forkJoin(
      berths.map((b) =>
        this.berthService.getBookings(b.id, tide.start, tide.end, call.id).pipe(
          map((res) => [b.id, res.data] as const),
          catchError(() => {
            failed = true;
            return of([b.id, [] as BerthBooking[]] as const);
          })
        )
      )
    ).subscribe((entries) => {
      this.bookingsByBerth.set(Object.fromEntries(entries));
      this.bookingsLoading.set(false);
      this.validateAssignment();
      if (failed) toast.error('Could not load bookings for some berths');
    });
  }

  onLanePicked(pick: LanePick): void {
    if (this.berthId.value !== pick.berthId) this.berthId.setValue(pick.berthId);
    this.pickStart(pick.start);
  }

  nudgeWindow(ms: number): void {
    const { start } = this.range();
    if (start) this.pickStart(new Date(start.getTime() + ms));
  }

  validateAssignment(): void {
    const warnings: string[] = [];
    const call = this.call();
    const berth = this.selectedBerth();

    if (!call || !berth) {
      this.validationWarnings.set(warnings);
      return;
    }

    const vessel = call.vessel;
    const { start, end } = this.range();
    const tide = this.tide();

    // Physical fit
    if (vessel.loa > berth.length) {
      warnings.push(`Vessel LOA (${vessel.loa}m) exceeds berth length (${berth.length}m)`);
    }
    if (vessel.draft > berth.maxDraft) {
      warnings.push(`Vessel draft (${vessel.draft}m) exceeds berth max draft (${berth.maxDraft}m)`);
    }
    if (vessel.type === 'CONTAINER' && berth.craneProfile !== 'GANTRY') {
      warnings.push('Container vessels require GANTRY crane profile');
    }

    if (start && end) {
      // Tide window
      if (tide && (start < tide.start || end > tide.end)) {
        warnings.push('Assigned window must be within tide window');
      }

      // Window order
      if (end <= start) {
        warnings.push('Window end must be after start');
      } else {
        // Existing bookings on this berth
        for (const booking of this.bookingsByBerth()[berth.id] ?? []) {
          const bookedStart = new Date(booking.start);
          const bookedEnd = new Date(booking.end);
          if (start < bookedEnd && end > bookedStart) {
            warnings.push(
              `Overlaps ${booking.vesselName} (${this.formatDateTime(bookedStart)} – ${this.formatDateTime(bookedEnd)})`
            );
          }
        }
      }
    }

    // Berth status
    if (berth.status !== 'FREE') {
      warnings.push(`Berth is currently ${berth.status.toLowerCase()}`);
    }

    this.validationWarnings.set(warnings);
  }

  async onSubmit(): Promise<void> {
    this.assignForm.markAllAsTouched();
    if (this.assignForm.invalid) {
      this.submitFailed.set(true);
      setTimeout(() => this.errorSummary()?.focusSummary());
      return;
    }

    this.submitFailed.set(false);

    this.validateAssignment();
    const warnings = this.validationWarnings();
    if (warnings.some((w) => w.includes('exceeds'))) {
      this.errorMessage.set('Cannot assign: vessel does not fit berth');
      return;
    }
    if (warnings.some((w) => w.startsWith('Overlaps'))) {
      this.errorMessage.set('Cannot assign: the window overlaps an existing booking on this berth');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    try {
      const call = this.call();
      if (!call) return;

      await this.vesselCallService.assignBerth(call.id, {
        berthId: this.berthId.value,
        windowStart: new Date(this.windowStart.value).toISOString(),
        windowEnd: new Date(this.windowEnd.value).toISOString(),
      }).toPromise();

      toast.success('Berth assigned successfully');
      this.assignForm.markAsPristine();
      this.router.navigate(['/vessel-calls', call.id]);
    } catch (error: any) {
      this.errorMessage.set(error.error?.error || 'Assignment failed');
      toast.error(this.errorMessage()!);
    } finally {
      this.isSubmitting.set(false);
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

  formatTime(dateString?: string | Date | null): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}