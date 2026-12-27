import { Component, ElementRef, input, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormGroup } from '@angular/forms';

export interface FieldLabelMap {
  [controlName: string]: string;
}

/**
 * Error summary shown at the top of a form after a failed submit.
 *
 * Why this exists: the forms previously called `markAllAsTouched()` and
 * returned, which revealed inline errors but announced nothing and left focus
 * where it was. On a long form (the vessel-call form is four steps) a keyboard
 * or screen-reader user got no indication that submission had failed at all,
 * nor any way to find the offending field.
 *
 * It complements the inline field errors rather than replacing them: each item
 * links to its own field so it can be jumped to directly.
 */
@Component({
  selector: 'app-form-error-summary',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (errors().length > 0) {
      <div
        #summary
        role="alert"
        tabindex="-1"
        class="rounded-xl border border-danger-300 bg-danger-50 dark:border-danger-800 dark:bg-danger-950/30 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger-500"
        aria-labelledby="form-error-summary-title"
      >
        <div class="flex items-start gap-3">
          <svg
            class="w-5 h-5 text-danger-700 dark:text-danger-400 mt-0.5 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div class="min-w-0">
            <h2
              id="form-error-summary-title"
              class="text-sm font-medium text-danger-900 dark:text-danger-200"
            >
              {{ title() }}
            </h2>
            <ul class="mt-2 space-y-1">
              @for (err of errors(); track err.control) {
                <li>
                  <a
                    [href]="'#' + err.control"
                    (click)="focusField($event, err.control)"
                    class="text-sm text-danger-800 dark:text-danger-300 underline hover:no-underline"
                  >
                    {{ err.message }}
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>
      </div>
    }
  `,
})
export class FormErrorSummaryComponent {
  form = input.required<FormGroup>();
  /** Maps control names to the words a person sees next to that field. */
  labels = input<FieldLabelMap>({});
  /** Set to true after a failed submit; nothing renders until then. */
  submitted = input<boolean>(false);

  private summaryEl = viewChild<ElementRef<HTMLDivElement>>('summary');

  title = input<string>('Check the highlighted fields before saving');

  errors = (): Array<{ control: string; message: string }> => {
    if (!this.submitted()) return [];
    const form = this.form();
    const labels = this.labels();

    return Object.keys(form.controls)
      .filter((name) => form.get(name)?.invalid)
      .map((name) => ({
        control: name,
        message: this.describe(name, labels[name] ?? name, form.get(name)!.errors),
      }));
  };

  /** Turns Angular's validator keys into something a person can act on. */
  private describe(_control: string, label: string, errors: Record<string, any> | null): string {
    if (!errors) return `${label} is invalid`;
    if (errors['required']) return `${label} is required`;
    if (errors['pattern']) return `${label} is not in the expected format`;
    if (errors['email']) return `${label} must be a valid email address`;
    if (errors['min'] !== undefined) return `${label} must be at least ${errors['min'].min}`;
    if (errors['max'] !== undefined) return `${label} must be at most ${errors['max'].max}`;
    if (errors['minlength']) return `${label} must be at least ${errors['minlength'].requiredLength} characters`;
    if (errors['maxlength']) return `${label} must be at most ${errors['maxlength'].requiredLength} characters`;
    return `${label} is invalid`;
  }

  /** Moves focus to the field itself, since `href="#id"` alone only scrolls. */
  focusField(event: Event, controlName: string): void {
    event.preventDefault();
    const el = document.getElementById(controlName);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  /** Called by the host form after a failed submit so the alert is found. */
  focusSummary(): void {
    this.summaryEl()?.nativeElement.focus();
  }
}
