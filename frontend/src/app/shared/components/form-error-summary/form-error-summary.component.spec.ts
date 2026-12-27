import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { FormErrorSummaryComponent } from './form-error-summary.component';

describe('FormErrorSummaryComponent', () => {
  let fixture: ComponentFixture<FormErrorSummaryComponent>;
  let comp: FormErrorSummaryComponent;
  let form: FormGroup;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FormErrorSummaryComponent] }).compileComponents();
    const fb = TestBed.inject(FormBuilder);
    form = fb.group({
      code: ['', [Validators.required, Validators.pattern(/^B\d{2,3}$/)]],
      name: ['', [Validators.required]],
      length: [null, [Validators.required, Validators.min(10)]],
    });
    fixture = TestBed.createComponent(FormErrorSummaryComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('labels', { code: 'Berth code', name: 'Berth name', length: 'Length' });
  });

  it('renders nothing until a submit has failed', () => {
    fixture.componentRef.setInput('submitted', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(comp.errors().length).toBe(0);
  });

  it('is an alert with a focusable container once submitted', () => {
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert).toBeTruthy();
    expect(alert.getAttribute('tabindex')).toBe('-1');
  });

  it('lists one actionable message per invalid field, using the human label', () => {
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    const msgs = comp.errors().map((e) => e.message);
    expect(msgs).toContain('Berth code is required');
    expect(msgs).toContain('Berth name is required');
    expect(msgs).toContain('Length is required');
  });

  it('links each item to its own field', () => {
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    const hrefs = Array.from<Element>(fixture.nativeElement.querySelectorAll('a'))
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('#code');
    expect(hrefs).toContain('#name');
  });

  it('drops a field from the list once it becomes valid', () => {
    form.get('name')!.setValue('Berth 1');
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    expect(comp.errors().map((e) => e.control)).not.toContain('name');
    expect(comp.errors().map((e) => e.control)).toContain('code');
  });

  it('describes pattern and min violations distinctly from required', () => {
    form.get('code')!.setValue('XX');
    form.get('length')!.setValue(2);
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    const byControl = new Map(comp.errors().map((e) => [e.control, e.message]));
    expect(byControl.get('code')).toContain('not in the expected format');
    expect(byControl.get('length')).toContain('at least 10');
  });

  it('falls back to the control name when no label is supplied', () => {
    fixture.componentRef.setInput('labels', {});
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();
    expect(comp.errors().map((e) => e.message)).toContain('code is required');
  });
});
