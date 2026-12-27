import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent — agent priorities', () => {
  let comp: DashboardComponent;

  const mk = (over: any = {}) => ({
    id: 'c1', status: 'REQUESTED', priority: 3,
    requestedETA: new Date(Date.now() + 5 * 3600_000).toISOString(),
    requestedETD: new Date(Date.now() + 30 * 3600_000).toISOString(),
    vessel: { name: 'MSC ONE', imo: '1111111', loa: 300, beam: 40, draft: 14, type: 'CONTAINER' },
    tideWindow: { earliest: '', latest: '' },
    ...over,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    comp = TestBed.createComponent(DashboardComponent).componentInstance;
  });

  it('picks the soonest un-berthed call as the next arrival', () => {
    comp.myCalls.set([
      mk({ id: 'later', requestedETA: new Date(Date.now() + 40 * 3600_000).toISOString() }),
      mk({ id: 'next', requestedETA: new Date(Date.now() + 2 * 3600_000).toISOString() }),
      mk({ id: 'done', status: 'DEPARTED', requestedETA: new Date(Date.now() + 1 * 3600_000).toISOString() }),
    ] as any);
    const next = comp.nextArrival();
    expect(next!.call.id).toBe('next');
    expect(next!.urgent).toBe(true);
    expect(next!.relative).toContain('Arriving in');
  });

  it('returns null when there is nothing inbound', () => {
    comp.myCalls.set([mk({ status: 'DEPARTED' })] as any);
    expect(comp.nextArrival()).toBeNull();
  });

  it('ignores calls with an unparseable ETA', () => {
    comp.myCalls.set([mk({ id: 'bad', requestedETA: 'not-a-date' })] as any);
    expect(comp.nextArrival()).toBeNull();
  });

  it('lists only unassigned REQUESTED calls, soonest first, capped at 5', () => {
    comp.myCalls.set([
      mk({ id: 'a', requestedETA: new Date(Date.now() + 9 * 3600_000).toISOString() }),
      mk({ id: 'b', requestedETA: new Date(Date.now() + 1 * 3600_000).toISOString() }),
      mk({ id: 'assigned', assignedBerth: { id: 'b1', code: 'B01', name: 'Berth 1' } }),
      mk({ id: 'confirmed', status: 'CONFIRMED' }),
    ] as any);
    const ids = comp.awaitingBerthCalls().map((c) => c.id);
    expect(ids).toEqual(['b', 'a']);
    expect(comp.awaitingBerthCount()).toBe(2);
  });

  it('formats missing dates as a dash instead of "Invalid Date"', () => {
    expect(comp.formatDateTime(undefined)).toBe('—');
    expect(comp.formatDateTime('nope')).toBe('—');
  });
});
