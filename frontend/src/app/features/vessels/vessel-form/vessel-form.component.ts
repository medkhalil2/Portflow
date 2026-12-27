import { Component, signal, computed, effect, OnInit, inject, viewChild} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { VesselService } from '../vessel.service';
import { ShippingLineService } from '../../shipping-lines/shipping-line.service';
import { Vessel, VesselType, ShippingLine } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { UnsavedChangesGuard, CanComponentDeactivate } from '../../../core/guards/unsaved-changes.guard';
import { FormErrorSummaryComponent, FieldLabelMap } from '../../../shared/components/form-error-summary/form-error-summary.component';

@Component({
  selector: 'app-vessel-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, FormErrorSummaryComponent],
  template: `
    <div class="p-4 lg:p-6">
      <div class="max-w-3xl mx-auto">
        <!-- Header -->
        <div class="mb-6 flex items-center justify-between">
          <div>
            <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
              {{ isEditing() ? 'Edit Vessel' : 'New Vessel' }}
            </h1>
            <p class="text-neutral-600 dark:text-primary-200 mt-1">
              {{ isEditing() ? 'Update vessel details' : 'Register a new vessel in the fleet' }}
            </p>
          </div>
          <a routerLink="/vessels" class="btn btn-secondary">
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </a>
        </div>

        <!-- Form -->
        <form [formGroup]="vesselForm" (ngSubmit)="onSubmit()" class="card p-6 space-y-6" #formRef="ngForm">
            <!-- Announced on failed submit, with a link to each invalid field. -->
            <app-form-error-summary
              #errorSummary
              [form]="vesselForm"
              [submitted]="submitFailed()"
              [labels]="fieldLabels"
            />

          <!-- Basic Info -->
          <fieldset>
            <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Basic Information</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="imo" class="label">IMO Number <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  id="imo"
                  formControlName="imo"
                  class="input"
                  placeholder="9789021"
                  maxlength="7"
                  [class.input-error]="imo.invalid && (imo.dirty || imo.touched)"
                    [attr.aria-invalid]="imo.invalid && (imo.dirty || imo.touched) ? true : null"
                    [attr.aria-describedby]="imo.invalid && (imo.dirty || imo.touched) ? 'imo-error' : null"
                  [readonly]="isEditing()"
                />
                @if (imo.invalid && (imo.dirty || imo.touched)) {
                  <p class="error-text" id="imo-error">
                    @if (imo.errors?.['required']) { IMO is required }
                    @else if (imo.errors?.['pattern']) { IMO must be exactly 7 digits }
                    @else if (imo.errors?.['imoExists']) { This IMO is already registered }
                  </p>
                }
                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">7-digit unique identifier</p>
              </div>

              <div>
                <label for="name" class="label">Vessel Name <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  id="name"
                  formControlName="name"
                  class="input"
                  placeholder="MSC GULSUN"
                  [class.input-error]="name.invalid && (name.dirty || name.touched)"
                    [attr.aria-invalid]="name.invalid && (name.dirty || name.touched) ? true : null"
                    [attr.aria-describedby]="name.invalid && (name.dirty || name.touched) ? 'name-error' : null"
                />
                @if (name.invalid && (name.dirty || name.touched)) {
                  <p class="error-text" id="name-error">Vessel name is required (2-100 characters)</p>
                }
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <div>
                <label for="type" class="label">Vessel Type <span class="text-red-500">*</span></label>
                <select id="type" formControlName="type" class="input" [class.input-error]="type.invalid && (type.dirty || type.touched)"
                    [attr.aria-invalid]="type.invalid && (type.dirty || type.touched) ? true : null"
                    [attr.aria-describedby]="type.invalid && (type.dirty || type.touched) ? 'type-error' : null">
                  <option value="">Select type</option>
                  @for (t of vesselTypes(); track t) {
                    <option [value]="t">{{ t }}</option>
                  }
                </select>
                @if (type.invalid && (type.dirty || type.touched)) {
                  <p class="error-text" id="type-error">Vessel type is required</p>
                }
              </div>

              <div>
                <label for="operatorId" class="label">Shipping Line <span class="text-red-500">*</span></label>
                <select id="operatorId" formControlName="operatorId" class="input" [class.input-error]="operatorId.invalid && (operatorId.dirty || operatorId.touched)"
                    [attr.aria-invalid]="operatorId.invalid && (operatorId.dirty || operatorId.touched) ? true : null"
                    [attr.aria-describedby]="operatorId.invalid && (operatorId.dirty || operatorId.touched) ? 'operatorId-error' : null">
                  <option value="">Select shipping line</option>
                  @for (sl of shippingLines(); track sl.id) {
                    <option [value]="sl.id">{{ sl.code }} - {{ sl.name }}</option>
                  }
                </select>
                @if (operatorId.invalid && (operatorId.dirty || operatorId.touched)) {
                  <p class="error-text" id="operatorId-error">Shipping line is required</p>
                }
              </div>
            </div>
          </fieldset>

          <!-- Dimensions -->
          <fieldset>
            <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Dimensions</legend>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label for="loa" class="label">Length Overall (LOA) <span class="text-red-500">*</span></label>
                <div class="relative">
                  <input
                    type="number"
                    id="loa"
                    formControlName="loa"
                    class="input pr-10"
                    placeholder="399.9"
                    step="0.1"
                    min="1"
                    max="500"
                    [class.input-error]="loa.invalid && (loa.dirty || loa.touched)"
                    [attr.aria-invalid]="loa.invalid && (loa.dirty || loa.touched) ? true : null"
                    [attr.aria-describedby]="loa.invalid && (loa.dirty || loa.touched) ? 'loa-error' : null"
                  />
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">m</span>
                </div>
                @if (loa.invalid && (loa.dirty || loa.touched)) {
                  <p class="error-text" id="loa-error">
                    @if (loa.errors?.['required']) { LOA is required }
                    @else if (loa.errors?.['min']) { Must be at least 1m }
                    @else if (loa.errors?.['max']) { Cannot exceed 500m }
                  </p>
                }
              </div>

              <div>
                <label for="beam" class="label">Beam <span class="text-red-500">*</span></label>
                <div class="relative">
                  <input
                    type="number"
                    id="beam"
                    formControlName="beam"
                    class="input pr-10"
                    placeholder="61.5"
                    step="0.1"
                    min="1"
                    max="100"
                    [class.input-error]="beam.invalid && (beam.dirty || beam.touched)"
                    [attr.aria-invalid]="beam.invalid && (beam.dirty || beam.touched) ? true : null"
                    [attr.aria-describedby]="beam.invalid && (beam.dirty || beam.touched) ? 'beam-error' : null"
                  />
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">m</span>
                </div>
                @if (beam.invalid && (beam.dirty || beam.touched)) {
                  <p class="error-text" id="beam-error">
                    @if (beam.errors?.['required']) { Beam is required }
                    @else if (beam.errors?.['min']) { Must be at least 1m }
                    @else if (beam.errors?.['max']) { Cannot exceed 100m }
                  </p>
                }
              </div>

              <div>
                <label for="draft" class="label">Max Draft <span class="text-red-500">*</span></label>
                <div class="relative">
                  <input
                    type="number"
                    id="draft"
                    formControlName="draft"
                    class="input pr-10"
                    placeholder="16.0"
                    step="0.1"
                    min="0.1"
                    max="30"
                    [class.input-error]="draft.invalid && (draft.dirty || draft.touched)"
                    [attr.aria-invalid]="draft.invalid && (draft.dirty || draft.touched) ? true : null"
                    [attr.aria-describedby]="draft.invalid && (draft.dirty || draft.touched) ? 'draft-error' : null"
                  />
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">m</span>
                </div>
                @if (draft.invalid && (draft.dirty || draft.touched)) {
                  <p class="error-text" id="draft-error">
                    @if (draft.errors?.['required']) { Draft is required }
                    @else if (draft.errors?.['min']) { Must be at least 0.1m }
                    @else if (draft.errors?.['max']) { Cannot exceed 30m }
                  </p>
                }
              </div>
            </div>

            <!-- Dimension preview -->
            @if (loa.value || beam.value || draft.value) {
              <div class="mt-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600">
                <p class="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">Dimension Summary</p>
                <div class="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p class="text-2xl font-bold text-primary-800 dark:text-primary-200">{{ loa.value || 0 }}m</p>
                    <p class="text-xs text-neutral-500 dark:text-neutral-400">Length</p>
                  </div>
                  <div>
                    <p class="text-2xl font-bold text-green-600 dark:text-green-400">{{ beam.value || 0 }}m</p>
                    <p class="text-xs text-gray-500 dark:text-gray-400">Beam</p>
                  </div>
                  <div>
                    <p class="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{{ draft.value || 0 }}m</p>
                    <p class="text-xs text-gray-500 dark:text-gray-400">Draft</p>
                  </div>
                </div>
              </div>
            }
          </fieldset>

          <!-- Error message -->
          @if (errorMessage()) {
            <div class="p-4 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800">
              <p class="text-sm text-red-700 dark:text-red-300">{{ errorMessage() }}</p>
            </div>
          }

          <!-- Actions -->
          <div class="flex flex-col sm:flex-row sm:justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <a routerLink="../" class="btn-secondary">Cancel</a>
            <button
              type="submit"
              [disabled]="vesselForm.invalid || isSubmitting()"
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
                {{ isEditing() ? 'Update Vessel' : 'Create Vessel' }}
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [],
})
export class VesselFormComponent implements OnInit, CanComponentDeactivate {
  vesselService = inject(VesselService);
  shippingLineService = inject(ShippingLineService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  isEditing = signal(false);
  vesselId = signal<string | null>(null);
  isSubmitting = signal(false);
  /** True once a submit has been rejected, so the summary can appear. */
  submitFailed = signal(false);

  private errorSummary = viewChild<FormErrorSummaryComponent>('errorSummary');

  /** Control name -> the label a person reads beside that field. */
  readonly fieldLabels: FieldLabelMap = {
    imo: 'IMO number',
    name: 'Vessel name',
    loa: 'Length overall',
    beam: 'Beam',
    draft: 'Draft',
    type: 'Vessel type',
    operatorId: 'Operator',
  };
  errorMessage = signal<string | null>(null);
  vesselTypes = signal<VesselType[]>([]);
  shippingLines = signal<ShippingLine[]>([]);

  vesselForm: FormGroup = this.fb.group({
    imo: ['', [Validators.required, Validators.pattern(/^\d{7}$/)]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    type: ['', [Validators.required]],
    operatorId: ['', [Validators.required]],
    loa: [null, [Validators.required, Validators.min(1), Validators.max(500)]],
    beam: [null, [Validators.required, Validators.min(1), Validators.max(100)]],
    draft: [null, [Validators.required, Validators.min(0.1), Validators.max(30)]],
  });

  get imo() { return this.vesselForm.get('imo')!; }
  get name() { return this.vesselForm.get('name')!; }
  get type() { return this.vesselForm.get('type')!; }
  get operatorId() { return this.vesselForm.get('operatorId')!; }
  get loa() { return this.vesselForm.get('loa')!; }
  get beam() { return this.vesselForm.get('beam')!; }
  get draft() { return this.vesselForm.get('draft')!; }

  ngOnInit(): void {
    this.loadReferenceData();

    // Check if editing
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== 'new') {
        this.isEditing.set(true);
        this.vesselId.set(id);
        this.loadVessel(id);
      }
    });
  }

  private loadReferenceData(): void {
    this.vesselService.getVesselTypes().subscribe({
      next: (res) => this.vesselTypes.set(res.data),
    });

    this.shippingLineService.getShippingLines().subscribe({
      next: (res) => this.shippingLines.set(res.data),
    });
  }

  private loadVessel(id: string): void {
    this.vesselService.getVessel(id).subscribe({
      next: (res) => {
        const vessel = res.data;
        this.vesselForm.patchValue({
          imo: vessel.imo,
          name: vessel.name,
          type: vessel.type,
          operatorId: vessel.operator?.id || vessel.operatorId,
          loa: vessel.loa,
          beam: vessel.beam,
          draft: vessel.draft,
        });
      },
      error: () => {
        toast.error('Failed to load vessel');
        this.vesselForm.markAsPristine();
        this.router.navigate(['/vessels']);
      },
    });
  }

  canDeactivate(): boolean {
    // See berth-form: the old `pristine || !isSubmitting()` always permitted
    // navigation away from a dirty form, so changes were silently discarded.
    if (this.vesselForm.pristine || this.isSubmitting()) return true;
    return confirm('You have unsaved changes. Leave this page and discard them?');
  }

  async onSubmit(): Promise<void> {
    if (this.vesselForm.invalid) {
      this.vesselForm.markAllAsTouched();
      this.submitFailed.set(true);
      setTimeout(() => this.errorSummary()?.focusSummary());
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    try {
      const formValue = this.vesselForm.value;

      if (this.isEditing() && this.vesselId()) {
        await this.vesselService.updateVessel(this.vesselId()!, formValue).toPromise();
        toast.success('Vessel updated successfully');
      } else {
        await this.vesselService.createVessel(formValue).toPromise();
        toast.success('Vessel created successfully');
      }

      this.vesselForm.markAsPristine();
      this.router.navigate(['/vessels']);
    } catch (error: any) {
      if (error.error?.code === 'IMO_EXISTS' || error.error?.code === 'DUPLICATE_KEY') {
        this.imo.setErrors({ imoExists: true });
        this.errorMessage.set('A vessel with this IMO already exists');
      } else {
        this.errorMessage.set(error.error?.error || 'Operation failed. Please try again.');
      }
      toast.error(this.errorMessage()!);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
