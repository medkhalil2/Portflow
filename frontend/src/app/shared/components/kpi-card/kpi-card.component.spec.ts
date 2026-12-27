import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { KpiCardComponent } from './kpi-card.component';

@Component({
  standalone: true,
  imports: [KpiCardComponent],
  template: `
    <app-kpi-card label="Awaiting Berth" [value]="3" icon="clock" color="warning" subLabel="pending allocation" />
    <app-kpi-card label="Active Calls" [value]="5" color="primary" [isPrimary]="true" [subValue]="9" subLabel="total calls" />
  `,
})
class HostComponent {}

describe('KpiCardComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('renders a subLabel that has no subValue', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('pending allocation');
  });

  it('renders subValue alongside subLabel when both given', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('9');
    expect(text).toContain('total calls');
  });

  it('gives non-primary cards an opaque surface', () => {
    const cards = fixture.nativeElement.querySelectorAll('article');
    expect(cards[0].className).toContain('bg-white');
    // Primary keeps its colour wash instead.
    expect(cards[1].className).toContain('bg-primary-50');
  });
});
