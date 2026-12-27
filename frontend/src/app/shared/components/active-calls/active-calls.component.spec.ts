import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActiveCallsComponent } from './active-calls.component';

describe('ActiveCallsComponent', () => {
  let fixture: ComponentFixture<ActiveCallsComponent>;
  let comp: ActiveCallsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveCallsComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ActiveCallsComponent);
    comp = fixture.componentInstance;
  });

  it('shows a first-run empty state when there are no calls at all', () => {
    fixture.componentRef.setInput('calls', []);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No vessel calls yet');
  });

  it('shows a tab-specific empty state when other tabs have calls', () => {
    fixture.componentRef.setInput('calls', [
      { id: '1', status: 'DEPARTED', priority: 3, requestedETA: '2024-01-01T00:00:00Z', requestedETD: '2024-01-02T00:00:00Z' },
    ]);
    fixture.detectChanges();
    comp.activeTab.set('PENDING');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('No pending vessel calls');
    expect(text).toContain('in other tabs');
  });

  it('renders a dash rather than "Invalid Date" for missing/bad dates', () => {
    expect(comp.formatDateTime(undefined)).toBe('—');
    expect(comp.formatDateTime('not-a-date')).toBe('—');
    expect(comp.formatTimeOnly(null)).toBe('—');
  });

  it('returns 0 (never NaN) for missing or zero-width windows', () => {
    const base: any = { id: '1', status: 'REQUESTED', priority: 3, requestedETA: '', requestedETD: '' };
    // No tideWindow at all.
    expect(comp.getTideProgress(base)).toBe(0);
    // Zero-width tide window would divide by zero.
    expect(comp.getTideProgress({ ...base, tideWindow: { earliest: '2024-01-01T00:00:00Z', latest: '2024-01-01T00:00:00Z' } })).toBe(0);
    // Zero-width assigned window.
    expect(comp.getAssignmentPercent({ ...base, assignedWindow: { start: '2024-01-01T00:00:00Z', end: '2024-01-01T00:00:00Z' } })).toBe(0);
    expect(comp.getAssignmentPercent(base)).toBe(0);
  });

  it('clamps an elapsed window to 100', () => {
    const call: any = {
      id: '1', status: 'BERTHED', priority: 3, requestedETA: '', requestedETD: '',
      assignedWindow: { start: '2000-01-01T00:00:00Z', end: '2000-01-02T00:00:00Z' },
    };
    expect(comp.getAssignmentPercent(call)).toBe(100);
  });
});

describe('ActiveCallsComponent — status & ordering', () => {
  let fixture: ComponentFixture<ActiveCallsComponent>;
  let comp: ActiveCallsComponent;

  const mk = (over: any = {}) => ({
    id: 'c1', status: 'REQUESTED', priority: 3,
    requestedETA: new Date(Date.now() + 3 * 3600_000).toISOString(),
    requestedETD: new Date(Date.now() + 30 * 3600_000).toISOString(),
    vessel: { name: 'MSC TEST', imo: '1234567', loa: 300, beam: 40, draft: 14, type: 'CONTAINER' },
    ...over,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveCallsComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ActiveCallsComponent);
    comp = fixture.componentInstance;
  });

  it('renders status as readable text plus an icon, not a raw enum', () => {
    fixture.componentRef.setInput('calls', [mk({ status: 'BERTHED' })]);
    fixture.detectChanges();
    const el = fixture.nativeElement;
    expect(el.textContent).toContain('Berthed');
    expect(el.textContent).not.toContain('BERTHED');
    // Status badge carries a non-colour cue.
    expect(el.querySelector('[role="tabpanel"] svg')).toBeTruthy();
  });

  it('exposes window progress as an accessible progressbar', () => {
    fixture.componentRef.setInput('calls', [mk({
      status: 'CONFIRMED',
      assignedWindow: {
        start: new Date(Date.now() - 3600_000).toISOString(),
        end: new Date(Date.now() + 3600_000).toISOString(),
      },
    })]);
    fixture.detectChanges();
    const bar = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(bar).toBeTruthy();
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(bar.getAttribute('aria-label')).toContain('MSC TEST');
  });

  it('counts calls per tab', () => {
    fixture.componentRef.setInput('calls', [
      mk({ id: 'a', status: 'REQUESTED' }),
      mk({ id: 'b', status: 'BERTHED' }),
      mk({ id: 'c', status: 'DEPARTED' }),
    ]);
    fixture.detectChanges();
    const counts = comp.tabCounts();
    expect(counts.ALL).toBe(3);
    expect(counts.PENDING).toBe(1);
    expect(counts.ACTIVE).toBe(1);
    expect(counts.COMPLETED).toBe(1);
  });

  it('orders the list by soonest ETA', () => {
    fixture.componentRef.setInput('calls', [
      mk({ id: 'late', requestedETA: new Date(Date.now() + 90 * 3600_000).toISOString() }),
      mk({ id: 'soon', requestedETA: new Date(Date.now() + 2 * 3600_000).toISOString() }),
    ]);
    fixture.detectChanges();
    expect(comp.filteredCalls().map((c) => c.id)).toEqual(['soon', 'late']);
  });

  it('flags imminent arrivals as urgent and ignores finished calls', () => {
    expect(comp.relativeEta(mk({ requestedETA: new Date(Date.now() + 2 * 3600_000).toISOString() }) as any)!.urgent).toBe(true);
    expect(comp.relativeEta(mk({ requestedETA: new Date(Date.now() + 48 * 3600_000).toISOString() }) as any)!.urgent).toBe(false);
    expect(comp.relativeEta(mk({ status: 'DEPARTED' }) as any)).toBeNull();
    // Overdue, still not berthed.
    const overdue = comp.relativeEta(mk({ requestedETA: new Date(Date.now() - 5 * 3600_000).toISOString() }) as any)!;
    expect(overdue.urgent).toBe(true);
    expect(overdue.text).toContain('overdue');
  });
});
