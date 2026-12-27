import { Component, signal, computed, effect, OnInit, inject, viewChild} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { VesselCallService } from '../vessel-call.service';
import { VesselService } from '../../vessels/vessel.service';
import { Vessel, VesselCall, VesselCallStatus, VesselType } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { UnsavedChangesGuard, CanComponentDeactivate } from '../../../core/guards/unsaved-changes.guard';
import { FormErrorSummaryComponent, FieldLabelMap } from '../../../shared/components/form-error-summary/form-error-summary.component';

interface FormStep {
  id: number;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-vessel-call-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, FormErrorSummaryComponent],
  template: `
    <div class="p-4 lg:p-6">
      <div class="max-w-4xl mx-auto">
        <!-- Header -->
        <div class="mb-6 flex items-center justify-between">
          <div>
            <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
              {{ isEditing() ? 'Edit Vessel Call' : 'New Vessel Call' }}
            </h1>
            <p class="text-neutral-600 dark:text-primary-200 mt-1">
              {{ isEditing() ? 'Update vessel call details' : 'Request a berth for a vessel arrival' }}
            </p>
          </div>
          <a routerLink="/vessel-calls" class="btn btn-secondary">
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </a>
        </div>

        <!-- Step Indicator -->
        <div class="card p-4 mb-6">
          <div class="flex items-center justify-between">
            @for (step of steps; track step.id) {
              <div class="flex items-center flex-1">
                <div class="flex items-center gap-2">
                  <div
                    class="w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all"
                    [class]="getStepClass(step.id)"
                  >
                    @if (currentStep() > step.id) {
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    } @else {
                      <span>{{ step.id }}</span>
                    }
                  </div>
                  <span class="text-sm font-medium hidden sm:block"
                        [class]="currentStep() >= step.id ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'">
                    {{ step.label }}
                  </span>
                </div>
                @if (step.id < steps.length) {
                  <div class="flex-1 h-px bg-neutral-200 dark:bg-neutral-700 mx-2"
                       [class.bg-primary-700]="currentStep() > step.id"></div>
                }
              </div>
            }
          </div>
        </div>

        <!-- Form -->
        <form [formGroup]="callForm" (ngSubmit)="onSubmit()" class="card p-6 space-y-6" #formRef="ngForm">
            <!-- Announced on failed submit, with a link to each invalid field. -->
            <app-form-error-summary
              #errorSummary
              [form]="callForm"
              [submitted]="submitFailed()"
              [labels]="fieldLabels"
            />

          <!-- Step 1: Vessel Selection -->
          @if (currentStep() === 1) {
            <fieldset>
              <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Step 1: Select Vessel</legend>

              <div class="space-y-4">
                <div>
                  <label for="vesselId" class="label">Vessel <span class="text-red-500">*</span></label>
                  <select
                    id="vesselId"
                    formControlName="vesselId"
                    class="input"
                    [class.input-error]="vesselId.invalid && (vesselId.dirty || vesselId.touched)"
                    [attr.aria-invalid]="vesselId.invalid && (vesselId.dirty || vesselId.touched) ? true : null"
                    [attr.aria-describedby]="vesselId.invalid && (vesselId.dirty || vesselId.touched) ? 'vesselId-error' : null"
                  >
                    <option value="">Select a vessel</option>
                    @for (vessel of availableVessels(); track vessel.id) {
                      <option [value]="vessel.id">
                        {{ vessel.name }} (IMO: {{ vessel.imo }}) - {{ vessel.loa }}m × {{ vessel.beam }}m × {{ vessel.draft }}m
                      </option>
                    }
                  </select>
                  @if (vesselId.invalid && (vesselId.dirty || vesselId.touched)) {
                    <p class="error-text" id="vesselId-error">Please select a vessel</p>
                  }
                </div>

                <!-- Vessel Preview -->
                @if (selectedVessel()) {
                  <div class="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600">
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p class="text-xs text-gray-500 dark:text-gray-400">Type</p>
                        <p class="font-medium">{{ selectedVessel()!.type }}</p>
                      </div>
                      <div>
                        <p class="text-xs text-gray-500 dark:text-gray-400">LOA</p>
                        <p class="font-medium">{{ selectedVessel()!.loa }}m</p>
                      </div>
                      <div>
                        <p class="text-xs text-gray-500 dark:text-gray-400">Beam</p>
                        <p class="font-medium">{{ selectedVessel()!.beam }}m</p>
                      </div>
                      <div>
                        <p class="text-xs text-gray-500 dark:text-gray-400">Draft</p>
                        <p class="font-medium">{{ selectedVessel()!.draft }}m</p>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </fieldset>
          }

          <!-- Step 2: Dates & Tide Window -->
          @if (currentStep() === 2) {
            <fieldset>
              <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Step 2: Schedule & Tide Window</legend>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label for="requestedETA" class="label">Requested ETA <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    id="requestedETA"
                    formControlName="requestedETA"
                    class="input"
                    [class.input-error]="requestedETA.invalid && (requestedETA.dirty || requestedETA.touched)"
                    [attr.aria-invalid]="requestedETA.invalid && (requestedETA.dirty || requestedETA.touched) ? true : null"
                    [attr.aria-describedby]="requestedETA.invalid && (requestedETA.dirty || requestedETA.touched) ? 'requestedETA-error' : null"
                  />
                  @if (requestedETA.invalid && (requestedETA.dirty || requestedETA.touched)) {
                    <p class="error-text" id="requestedETA-error">Requested ETA is required</p>
                  }
                </div>

                <div>
                  <label for="requestedETD" class="label">Requested ETD <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    id="requestedETD"
                    formControlName="requestedETD"
                    class="input"
                    [class.input-error]="requestedETD.invalid && (requestedETD.dirty || requestedETD.touched)"
                    [attr.aria-invalid]="requestedETD.invalid && (requestedETD.dirty || requestedETD.touched) ? true : null"
                    [attr.aria-describedby]="requestedETD.invalid && (requestedETD.dirty || requestedETD.touched) ? 'requestedETD-error' : null"
                  />
                  @if (requestedETD.invalid && (requestedETD.dirty || requestedETD.touched)) {
                    <p class="error-text" id="requestedETD-error">Requested ETD is required</p>
                  }
                </div>

                <div>
                  <label for="tideEarliest" class="label">Tide Window Earliest <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    id="tideEarliest"
                    formControlName="tideEarliest"
                    class="input"
                    [class.input-error]="tideEarliest.invalid && (tideEarliest.dirty || tideEarliest.touched)"
                    [attr.aria-invalid]="tideEarliest.invalid && (tideEarliest.dirty || tideEarliest.touched) ? true : null"
                    [attr.aria-describedby]="tideEarliest.invalid && (tideEarliest.dirty || tideEarliest.touched) ? 'tideEarliest-error' : null"
                  />
                  @if (tideEarliest.invalid && (tideEarliest.dirty || tideEarliest.touched)) {
                    <p class="error-text" id="tideEarliest-error">Tide window earliest is required</p>
                  }
                </div>

                <div>
                  <label for="tideLatest" class="label">Tide Window Latest <span class="text-red-500">*</span></label>
                  <input
                    type="datetime-local"
                    id="tideLatest"
                    formControlName="tideLatest"
                    class="input"
                    [class.input-error]="tideLatest.invalid && (tideLatest.dirty || tideLatest.touched)"
                    [attr.aria-invalid]="tideLatest.invalid && (tideLatest.dirty || tideLatest.touched) ? true : null"
                    [attr.aria-describedby]="tideLatest.invalid && (tideLatest.dirty || tideLatest.touched) ? 'tideLatest-error' : null"
                  />
                  @if (tideLatest.invalid && (tideLatest.dirty || tideLatest.touched)) {
                    <p class="error-text" id="tideLatest-error">Tide window latest is required</p>
                  }
                </div>
              </div>

              <div class="p-4 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
                <p class="text-sm text-neutral-800 dark:text-neutral-200">
                  <strong>Note:</strong> The requested ETA/ETD must fall within the tide window.
                  The system will validate this on submission.
                </p>
              </div>
            </fieldset>
          }

          <!-- Step 3: Priority & Details -->
          @if (currentStep() === 3) {
            <fieldset>
              <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Step 3: Priority & Details</legend>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label for="priority" class="label">Priority <span class="text-red-500">*</span></label>
                  <select
                    id="priority"
                    formControlName="priority"
                    class="input"
                    [class.input-error]="priority.invalid && (priority.dirty || priority.touched)"
                    [attr.aria-invalid]="priority.invalid && (priority.dirty || priority.touched) ? true : null"
                    [attr.aria-describedby]="priority.invalid && (priority.dirty || priority.touched) ? 'priority-error' : null"
                  >
                    <option value="1">1 - Low</option>
                    <option value="2">2</option>
                    <option value="3">3 - Normal</option>
                    <option value="4">4 - High</option>
                    <option value="5">5 - Critical</option>
                  </select>
                  @if (priority.invalid && (priority.dirty || priority.touched)) {
                    <p class="error-text" id="priority-error">Priority is required</p>
                  }
                </div>
              </div>

              <div class="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600">
                <p class="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">Priority Guide</p>
                <ul class="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                  <li>• <strong>1-2:</strong> Flexible timing, non-urgent</li>
                  <li>• <strong>3:</strong> Standard operations</li>
                  <li>• <strong>4:</strong> Time-sensitive, preferred slot</li>
                  <li>• <strong>5:</strong> Critical, highest priority for allocation</li>
                </ul>
              </div>
            </fieldset>
          }

          <!-- Step 4: Review (if not editing) -->
          @if (currentStep() === 4 && !isEditing()) {
            <fieldset>
              <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Step 4: Review & Submit</legend>

              <div class="space-y-4">
                <div class="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600">
                  <h4 class="font-medium text-gray-900 dark:text-gray-100 mb-3">Vessel Call Summary</h4>
                  <dl class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <dt class="text-gray-500 dark:text-gray-400">Vessel</dt>
                    <dd class="font-medium">{{ selectedVessel()?.name }} ({{ selectedVessel()?.imo }})</dd>
                    <dt class="text-gray-500 dark:text-gray-400">Type / Dimensions</dt>
                    <dd class="font-medium">{{ selectedVessel()?.type }} • {{ selectedVessel()?.loa }}m × {{ selectedVessel()?.beam }}m × {{ selectedVessel()?.draft }}m</dd>
                    <dt class="text-gray-500 dark:text-gray-400">Requested ETA</dt>
                    <dd class="font-medium">{{ formatDateTime(requestedETA.value) }}</dd>
                    <dt class="text-gray-500 dark:text-gray-400">Requested ETD</dt>
                    <dd class="font-medium">{{ formatDateTime(requestedETD.value) }}</dd>
                    <dt class="text-gray-500 dark:text-gray-400">Tide Window</dt>
                    <dd class="font-medium">{{ formatDateTime(tideEarliest.value) }} - {{ formatDateTime(tideLatest.value) }}</dd>
                    <dt class="text-gray-500 dark:text-gray-400">Priority</dt>
                    <dd class="font-medium">P{{ priority.value }} {{ getPriorityLabel(priority.value) }}</dd>
                  </dl>
                </div>
              </div>
            </fieldset>
          }

          <!-- Error message -->
          @if (errorMessage()) {
            <div class="p-4 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800">
              <p class="text-sm text-red-700 dark:text-red-300">{{ errorMessage() }}</p>
            </div>
          }

          <!-- Navigation -->
          <div class="flex flex-col sm:flex-row sm:justify-between gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div class="flex gap-2">
              @if (currentStep() > 1) {
                <button
                  type="button"
                  (click)="prevStep()"
                  class="btn-secondary"
                >
                  <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                  </svg>
                  Previous
                </button>
              }
            </div>

            <div class="flex gap-2">
              @if (currentStep() < (isEditing() ? 3 : 4)) {
                <button
                  type="button"
                  (click)="nextStep()"
                  class="btn-primary"
                >
                  Next
                  <svg class="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              } @else {
                <button
                  type="submit"
                  [disabled]="callForm.invalid || isSubmitting()"
                  class="btn-primary"
                >
                  @if (isSubmitting()) {
                    <span class="flex items-center justify-center gap-2">
                      <svg class="animate-spin h-5 w-5" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      {{ isEditing() ? 'Updating...' : 'Creating...' }}
                    </span>
                  } @else {
                    {{ isEditing() ? 'Update Vessel Call' : 'Create Vessel Call' }}
                  }
                </button>
              }
            </div>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [],
})
export class VesselCallFormComponent implements OnInit, CanComponentDeactivate {
  vesselCallService = inject(VesselCallService);
  vesselService = inject(VesselService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  isEditing = signal(false);
  callId = signal<string | null>(null);
  isSubmitting = signal(false);
  /** True once a submit has been rejected, so the summary can appear. */
  submitFailed = signal(false);

  private errorSummary = viewChild<FormErrorSummaryComponent>('errorSummary');

  /** Control name -> the label a person reads beside that field. */
  readonly fieldLabels: FieldLabelMap = {
    vesselId: 'Vessel',
    requestedETA: 'Requested ETA',
    requestedETD: 'Requested ETD',
    tideEarliest: 'Tide window start',
    tideLatest: 'Tide window end',
    priority: 'Priority',
  };
  errorMessage = signal<string | null>(null);
  currentStep = signal(1);
  availableVessels = signal<Vessel[]>([]);
  selectedVessel = signal<Vessel | null>(null);

  steps: FormStep[] = [
    { id: 1, label: 'Vessel', icon: 'ship' },
    { id: 2, label: 'Schedule', icon: 'calendar' },
    { id: 3, label: 'Priority', icon: 'flag' },
    { id: 4, label: 'Review', icon: 'check' },
  ];

  callForm: FormGroup = this.fb.group({
    vesselId: ['', [Validators.required]],
    requestedETA: ['', [Validators.required]],
    requestedETD: ['', [Validators.required]],
    tideEarliest: ['', [Validators.required]],
    tideLatest: ['', [Validators.required]],
    priority: [3, [Validators.required, Validators.min(1), Validators.max(5)]],
  });

  get vesselId() { return this.callForm.get('vesselId')!; }
  get requestedETA() { return this.callForm.get('requestedETA')!; }
  get requestedETD() { return this.callForm.get('requestedETD')!; }
  get tideEarliest() { return this.callForm.get('tideEarliest')!; }
  get tideLatest() { return this.callForm.get('tideLatest')!; }
  get priority() { return this.callForm.get('priority')!; }

  ngOnInit(): void {
    this.loadVessels();

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== 'new') {
        this.isEditing.set(true);
        this.callId.set(id);
        this.loadCall(id);
      }
    });

    // Watch vessel selection
    this.vesselId.valueChanges.subscribe((vesselId) => {
      const vessel = this.availableVessels().find((v) => v.id === vesselId);
      this.selectedVessel.set(vessel || null);
    });
  }

  private loadVessels(): void {
    this.vesselService.getVessels({ limit: 100 }).subscribe({
      next: (res) => this.availableVessels.set(res.data),
    });
  }

  private loadCall(id: string): void {
    this.vesselCallService.getVesselCall(id).subscribe({
      next: (res) => {
        const call = res.data;
        this.selectedVessel.set(call.vessel || null);

        // Format dates for a datetime-local input, which expects *local* wall
        // time. `toISOString()` yields UTC, so using it here shifted every
        // loaded ETA/ETD by the viewer's UTC offset (and the value was then
        // re-sent as if it were local, compounding the drift on each save).
        const formatForInput = (dateStr?: string | Date) => {
          if (!dateStr) return '';
          const d = new Date(dateStr);
          if (Number.isNaN(d.getTime())) return '';
          const pad = (n: number) => String(n).padStart(2, '0');
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };

        this.callForm.patchValue({
          vesselId: call.vessel?.id,
          requestedETA: formatForInput(call.requestedETA),
          requestedETD: formatForInput(call.requestedETD),
          tideEarliest: formatForInput(call.tideWindow.earliest || call.tideWindow.start),
          tideLatest: formatForInput(call.tideWindow.latest || call.tideWindow.end),
          priority: call.priority,
        });

        // Disable vessel selection when editing
        this.vesselId.disable();
      },
      error: () => {
        toast.error('Failed to load vessel call');
        this.callForm.markAsPristine();
        this.router.navigate(['/vessel-calls']);
      },
    });
  }

  canDeactivate(): boolean {
    // See berth-form: the old `pristine || !isSubmitting()` always permitted
    // navigation away from a dirty form, so changes were silently discarded.
    if (this.callForm.pristine || this.isSubmitting()) return true;
    return confirm('You have unsaved changes. Leave this page and discard them?');
  }

  getStepClass(stepId: number): string {
    if (this.currentStep() > stepId) {
      return 'bg-green-500 text-white';
    }
    if (this.currentStep() === stepId) {
      return 'bg-primary-900 dark:bg-primary-50 text-white dark:text-primary-900';
    }
    return 'bg-neutral-200 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400';
  }

  getPriorityLabel(priority: number): string {
    const labels: Record<number, string> = {
      1: '(Low)',
      2: '(Low)',
      3: '(Normal)',
      4: '(High)',
      5: '(Critical)',
    };
    return labels[priority] || '';
  }

  formatDateTime(dateStr: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  nextStep(): void {
    // Validate current step
    const currentStepControls = this.getStepControls(this.currentStep());
    let valid = true;
    for (const control of currentStepControls) {
      control.markAsTouched();
      if (control.invalid) valid = false;
    }
    if (!valid) return;

    // Cross-step validation for step 2
    if (this.currentStep() === 2) {
      const eta = new Date(this.requestedETA.value);
      const etd = new Date(this.requestedETD.value);
      const tideEarly = new Date(this.tideEarliest.value);
      const tideLate = new Date(this.tideLatest.value);

      if (etd <= eta) {
        this.errorMessage.set('ETD must be after ETA');
        return;
      }
      if (tideLate <= tideEarly) {
        this.errorMessage.set('Tide window latest must be after earliest');
        return;
      }
      if (eta < tideEarly || etd > tideLate) {
        this.errorMessage.set('Requested window must be within tide window');
        return;
      }
    }

    this.errorMessage.set(null);
    this.currentStep.update((s) => s + 1);
  }

  prevStep(): void {
    this.currentStep.update((s) => s - 1);
    this.errorMessage.set(null);
  }

  private getStepControls(step: number): any[] {
    switch (step) {
      case 1: return [this.vesselId];
      case 2: return [this.requestedETA, this.requestedETD, this.tideEarliest, this.tideLatest];
      case 3: return [this.priority];
      default: return [];
    }
  }

  async onSubmit(): Promise<void> {
    // Final validation. Jumping to step 1 without saying why left the user to
    // hunt for the problem across four steps; the summary now names each field.
    this.callForm.markAllAsTouched();
    if (this.callForm.invalid) {
      this.currentStep.set(1);
      this.submitFailed.set(true);
      setTimeout(() => this.errorSummary()?.focusSummary());
      return;
    }

    this.submitFailed.set(false);

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    try {
      const formValue = this.callForm.getRawValue(); // Include disabled vesselId

      const data = {
        vesselId: formValue.vesselId,
        requestedETA: new Date(formValue.requestedETA).toISOString(),
        requestedETD: new Date(formValue.requestedETD).toISOString(),
        priority: formValue.priority,
        tideWindow: {
          earliest: new Date(formValue.tideEarliest).toISOString(),
          latest: new Date(formValue.tideLatest).toISOString(),
        },
      };

      if (this.isEditing() && this.callId()) {
        await this.vesselCallService.updateVesselCall(this.callId()!, data).toPromise();
        toast.success('Vessel call updated successfully');
      } else {
        await this.vesselCallService.createVesselCall(data).toPromise();
        toast.success('Vessel call created successfully');
      }

      this.callForm.markAsPristine();
      this.router.navigate(['/vessel-calls']);
    } catch (error: any) {
      this.errorMessage.set(error.error?.error || 'Operation failed. Please try again.');
      toast.error(this.errorMessage()!);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
