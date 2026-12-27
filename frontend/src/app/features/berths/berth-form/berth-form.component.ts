import { Component, signal, computed, effect, OnInit, inject, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { BerthService } from '../berth.service';
import { Berth, BerthStatus } from '@port-management/shared';
import { toast } from 'ngx-sonner';
import { UnsavedChangesGuard, CanComponentDeactivate } from '../../../core/guards/unsaved-changes.guard';
import { FormErrorSummaryComponent, FieldLabelMap } from '../../../shared/components/form-error-summary/form-error-summary.component';

@Component({
  selector: 'app-berth-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, FormErrorSummaryComponent],
  template: `
    <div class="p-4 lg:p-6">
      <div class="max-w-2xl mx-auto">
        <!-- Header -->
        <div class="mb-6 flex items-center justify-between">
          <div>
            <h1 class="text-2xl lg:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
              {{ isEditing() ? 'Edit Berth' : 'New Berth' }}
            </h1>
            <p class="text-neutral-600 dark:text-primary-200 mt-1">
              {{ isEditing() ? 'Update berth configuration' : 'Add a new berth to the terminal' }}
            </p>
          </div>
          <a routerLink="/berths" class="btn btn-secondary">
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </a>
        </div>

        <!-- Form -->
        <form [formGroup]="berthForm" (ngSubmit)="onSubmit()" class="card p-6 space-y-6" #formRef="ngForm">
          <!-- Announced on failed submit, with a link to each invalid field. -->
          <app-form-error-summary
            #errorSummary
            [form]="berthForm"
            [submitted]="submitFailed()"
            [labels]="fieldLabels"
          />

          <!-- Basic Info -->
          <fieldset>
            <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Basic Information</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="code" class="label">Berth Code <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  id="code"
                  formControlName="code"
                  class="input uppercase"
                  placeholder="B01"
                  maxlength="10"
                  [class.input-error]="code.invalid && (code.dirty || code.touched)"
                  [attr.aria-invalid]="code.invalid && (code.dirty || code.touched) ? true : null"
                  [attr.aria-describedby]="code.invalid && (code.dirty || code.touched) ? 'code-error' : null"
                  [readonly]="isEditing()"
                />
                @if (code.invalid && (code.dirty || code.touched)) {
                  <p class="error-text" id="code-error">
                    @if (code.errors?.['required']) { Code is required }
                    @else if (code.errors?.['pattern']) { Format: B followed by 2-3 digits (e.g., B01) }
                  </p>
                }
                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">Format: B + 2-3 digits (e.g., B01, B001)</p>
              </div>

              <div>
                <label for="name" class="label">Berth Name <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  id="name"
                  formControlName="name"
                  class="input"
                  placeholder="Berth 1 - Container Terminal"
                  [class.input-error]="name.invalid && (name.dirty || name.touched)"
                  [attr.aria-invalid]="name.invalid && (name.dirty || name.touched) ? true : null"
                  [attr.aria-describedby]="name.invalid && (name.dirty || name.touched) ? 'name-error' : null"
                />
                @if (name.invalid && (name.dirty || name.touched)) {
                  <p class="error-text" id="name-error">Berth name is required (2-50 characters)</p>
                }
              </div>
            </div>
          </fieldset>

          <!-- Dimensions -->
          <fieldset>
            <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Dimensions & Capacity</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="length" class="label">Length (m) <span class="text-red-500">*</span></label>
                <div class="relative">
                  <input
                    type="number"
                    id="length"
                    formControlName="length"
                    class="input pr-10"
                    placeholder="400"
                    step="1"
                    min="10"
                    max="500"
                    [class.input-error]="length.invalid && (length.dirty || length.touched)"
                  [attr.aria-invalid]="length.invalid && (length.dirty || length.touched) ? true : null"
                  [attr.aria-describedby]="length.invalid && (length.dirty || length.touched) ? 'length-error' : null"
                  />
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">m</span>
                </div>
                @if (length.invalid && (length.dirty || length.touched)) {
                  <p class="error-text" id="length-error">
                    @if (length.errors?.['required']) { Length is required }
                    @else if (length.errors?.['min']) { Minimum 10m }
                    @else if (length.errors?.['max']) { Maximum 500m }
                  </p>
                }
              </div>

              <div>
                <label for="maxDraft" class="label">Max Draft (m) <span class="text-red-500">*</span></label>
                <div class="relative">
                  <input
                    type="number"
                    id="maxDraft"
                    formControlName="maxDraft"
                    class="input pr-10"
                    placeholder="16.5"
                    step="0.1"
                    min="1"
                    max="30"
                    [class.input-error]="maxDraft.invalid && (maxDraft.dirty || maxDraft.touched)"
                  [attr.aria-invalid]="maxDraft.invalid && (maxDraft.dirty || maxDraft.touched) ? true : null"
                  [attr.aria-describedby]="maxDraft.invalid && (maxDraft.dirty || maxDraft.touched) ? 'maxDraft-error' : null"
                  />
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">m</span>
                </div>
                @if (maxDraft.invalid && (maxDraft.dirty || maxDraft.touched)) {
                  <p class="error-text" id="maxDraft-error">
                    @if (maxDraft.errors?.['required']) { Max draft is required }
                    @else if (maxDraft.errors?.['min']) { Minimum 1m }
                    @else if (maxDraft.errors?.['max']) { Maximum 30m }
                  </p>
                }
              </div>
            </div>

            <div class="mt-4">
              <label for="craneProfile" class="label">Crane Profile <span class="text-red-500">*</span></label>
              <select
                id="craneProfile"
                formControlName="craneProfile"
                class="input"
                [class.input-error]="craneProfile.invalid && (craneProfile.dirty || craneProfile.touched)"
                  [attr.aria-invalid]="craneProfile.invalid && (craneProfile.dirty || craneProfile.touched) ? true : null"
                  [attr.aria-describedby]="craneProfile.invalid && (craneProfile.dirty || craneProfile.touched) ? 'craneProfile-error' : null"
              >
                <option value="">Select crane profile</option>
                <option value="GANTRY">GANTRY - Container cranes</option>
                <option value="MOBILE">MOBILE - Mobile harbor cranes</option>
                <option value="NONE">NONE - No cranes (bulk/general)</option>
              </select>
              @if (craneProfile.invalid && (craneProfile.dirty || craneProfile.touched)) {
                <p class="error-text" id="craneProfile-error">Crane profile is required</p>
              }
            </div>
          </fieldset>

          <!-- Location -->
          <fieldset>
            <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Location</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="lat" class="label">Latitude <span class="text-red-500">*</span></label>
                <input
                  type="number"
                  id="lat"
                  formControlName="lat"
                  class="input"
                  placeholder="36.8381"
                  step="0.0001"
                  min="-90"
                  max="90"
                  [class.input-error]="lat.invalid && (lat.dirty || lat.touched)"
                  [attr.aria-invalid]="lat.invalid && (lat.dirty || lat.touched) ? true : null"
                  [attr.aria-describedby]="lat.invalid && (lat.dirty || lat.touched) ? 'lat-error' : null"
                />
                @if (lat.invalid && (lat.dirty || lat.touched)) {
                  <p class="error-text" id="lat-error">
                    @if (lat.errors?.['required']) { Latitude is required }
                    @else if (lat.errors?.['min'] || lat.errors?.['max']) { Must be between -90 and 90 }
                  </p>
                }
              </div>

              <div>
                <label for="lng" class="label">Longitude <span class="text-red-500">*</span></label>
                <input
                  type="number"
                  id="lng"
                  formControlName="lng"
                  class="input"
                  placeholder="10.2211"
                  step="0.0001"
                  min="-180"
                  max="180"
                  [class.input-error]="lng.invalid && (lng.dirty || lng.touched)"
                  [attr.aria-invalid]="lng.invalid && (lng.dirty || lng.touched) ? true : null"
                  [attr.aria-describedby]="lng.invalid && (lng.dirty || lng.touched) ? 'lng-error' : null"
                />
                @if (lng.invalid && (lng.dirty || lng.touched)) {
                  <p class="error-text" id="lng-error">
                    @if (lng.errors?.['required']) { Longitude is required }
                    @else if (lng.errors?.['min'] || lng.errors?.['max']) { Must be between -180 and 180 }
                  </p>
                }
              </div>
            </div>
          </fieldset>

          <!-- Status (only for editing) -->
          @if (isEditing()) {
            <fieldset>
              <legend class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">Status</legend>
              <div>
                <label for="status" class="label">Current Status</label>
                <select
                  id="status"
                  formControlName="status"
                  class="input"
                >
                  <option value="FREE">FREE - Available</option>
                  <option value="OCCUPIED">OCCUPIED - Vessel berthed</option>
                  <option value="MAINTENANCE">MAINTENANCE - Under maintenance</option>
                </select>
              </div>
            </fieldset>
          }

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
              [disabled]="berthForm.invalid || isSubmitting()"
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
                {{ isEditing() ? 'Update Berth' : 'Create Berth' }}
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [],
})
export class BerthFormComponent implements OnInit, CanComponentDeactivate {
  berthService = inject(BerthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  isEditing = signal(false);
  berthId = signal<string | null>(null);
  isSubmitting = signal(false);
  errorMessage = signal<string | null>(null);
  /** True once a submit has been rejected, so the error summary can appear. */
  submitFailed = signal(false);

  private errorSummary = viewChild<FormErrorSummaryComponent>('errorSummary');

  /** Control name -> the label a person reads beside that field. */
  readonly fieldLabels: FieldLabelMap = {
    code: 'Berth code',
    name: 'Berth name',
    length: 'Length',
    maxDraft: 'Max draft',
    craneProfile: 'Crane profile',
    lat: 'Latitude',
    lng: 'Longitude',
  };

  berthForm: FormGroup = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(/^B\d{2,3}$/)]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    length: [null, [Validators.required, Validators.min(10), Validators.max(500)]],
    maxDraft: [null, [Validators.required, Validators.min(1), Validators.max(30)]],
    craneProfile: ['', [Validators.required]],
    lat: [null, [Validators.required, Validators.min(-90), Validators.max(90)]],
    lng: [null, [Validators.required, Validators.min(-180), Validators.max(180)]],
    status: ['FREE'],
  });

  get code() { return this.berthForm.get('code')!; }
  get name() { return this.berthForm.get('name')!; }
  get length() { return this.berthForm.get('length')!; }
  get maxDraft() { return this.berthForm.get('maxDraft')!; }
  get craneProfile() { return this.berthForm.get('craneProfile')!; }
  get lat() { return this.berthForm.get('lat')!; }
  get lng() { return this.berthForm.get('lng')!; }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== 'new') {
        this.isEditing.set(true);
        this.berthId.set(id);
        this.loadBerth(id);
      }
    });
  }

  private loadBerth(id: string): void {
    this.berthService.getBerth(id).subscribe({
      next: (res) => {
        const berth = res.data;
        this.berthForm.patchValue({
          code: berth.code,
          name: berth.name,
          length: berth.length,
          maxDraft: berth.maxDraft,
          craneProfile: berth.craneProfile,
          lat: berth.coordinates.lat,
          lng: berth.coordinates.lng,
          status: berth.status,
        });
      },
      error: () => {
        toast.error('Failed to load berth');
        this.berthForm.markAsPristine();
        this.router.navigate(['/berths']);
      },
    });
  }

  canDeactivate(): boolean {
    // Allow navigation when there is nothing to lose (untouched form, or a save
    // in flight that already called markAsPristine). Otherwise ask.
    // The previous `pristine || !isSubmitting()` was always true for a dirty,
    // idle form, so the warning never appeared.
    if (this.berthForm.pristine || this.isSubmitting()) return true;
    return confirm('You have unsaved changes. Leave this page and discard them?');
  }

  async onSubmit(): Promise<void> {
    if (this.berthForm.invalid) {
      // Reveal inline errors, show the summary, then move focus to it so the
      // failure is announced instead of silently doing nothing.
      this.berthForm.markAllAsTouched();
      this.submitFailed.set(true);
      setTimeout(() => this.errorSummary()?.focusSummary());
      return;
    }

    this.submitFailed.set(false);
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    try {
      const formValue = this.berthForm.value;
      const data = {
        code: formValue.code.toUpperCase(),
        name: formValue.name,
        length: formValue.length,
        maxDraft: formValue.maxDraft,
        craneProfile: formValue.craneProfile,
        coordinates: {
          lat: formValue.lat,
          lng: formValue.lng,
        },
        status: formValue.status,
      };

      if (this.isEditing() && this.berthId()) {
        await this.berthService.updateBerth(this.berthId()!, data).toPromise();
        toast.success('Berth updated successfully');
      } else {
        await this.berthService.createBerth(data).toPromise();
        toast.success('Berth created successfully');
      }

      this.berthForm.markAsPristine();
      this.router.navigate(['/berths']);
    } catch (error: any) {
      if (error.error?.code === 'CODE_EXISTS' || error.error?.code === 'DUPLICATE_KEY') {
        this.code.setErrors({ codeExists: true });
        this.errorMessage.set('A berth with this code already exists');
      } else {
        this.errorMessage.set(error.error?.error || 'Operation failed. Please try again.');
      }
      toast.error(this.errorMessage()!);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
