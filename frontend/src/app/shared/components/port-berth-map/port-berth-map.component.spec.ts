import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortBerthMapComponent, MapBerthItem } from './port-berth-map.component';

const berth = (over: Partial<MapBerthItem> = {}): MapBerthItem => ({
  id: 'b1', code: 'B01', name: 'Berth 1', length: 300, maxDraft: 14,
  craneProfile: 'GANTRY', status: 'FREE', ...over,
});

describe('PortBerthMapComponent', () => {
  let fixture: ComponentFixture<PortBerthMapComponent>;
  let comp: PortBerthMapComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortBerthMapComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(PortBerthMapComponent);
    comp = fixture.componentInstance;
  });

  const layoutFits = () => {
    const placed = comp.positionedBerths();
    const right = placed[placed.length - 1].x + placed[placed.length - 1].width;
    // Must land exactly on the inner right edge (svgWidth - padding).
    expect(right).toBe(comp.svgWidth() - 16);
    // No overlaps or gaps between adjacent slots.
    for (let i = 1; i < placed.length; i++) {
      expect(placed[i].x).toBe(placed[i - 1].x + placed[i - 1].width);
    }
    // Every slot is at least the minimum readable width.
    placed.forEach((p) => expect(p.width).toBeGreaterThanOrEqual(149));
  };

  it('keeps mixed-length berths inside the viewBox', () => {
    // This configuration overflowed the viewBox by 48px before the fix.
    fixture.componentRef.setInput('berths', [400, 350, 300, 250, 200, 180].map(
      (length, i) => berth({ id: 'b' + i, code: 'B0' + i, length })
    ));
    fixture.detectChanges();
    layoutFits();
  });

  it('handles one short berth beside a long one', () => {
    fixture.componentRef.setInput('berths', [400, 120, 120, 120].map(
      (length, i) => berth({ id: 'b' + i, code: 'B0' + i, length })
    ));
    fixture.detectChanges();
    layoutFits();
  });

  it('handles equal lengths and a single berth', () => {
    fixture.componentRef.setInput('berths', Array.from({ length: 8 }, (_, i) =>
      berth({ id: 'b' + i, code: 'B0' + i, length: 200 })));
    fixture.detectChanges();
    layoutFits();

    fixture.componentRef.setInput('berths', [berth()]);
    fixture.detectChanges();
    layoutFits();
  });

  it('exposes each berth as a labelled, focusable button', () => {
    fixture.componentRef.setInput('berths', [
      berth({ status: 'OCCUPIED', liveStatus: 'BERTHED', currentCall: { vesselName: 'MSC GULSUN' } }),
    ]);
    fixture.detectChanges();
    const g = fixture.nativeElement.querySelector('g[role="button"]');
    expect(g).toBeTruthy();
    expect(g.getAttribute('tabindex')).toBe('0');
    const label = g.getAttribute('aria-label');
    expect(label).toContain('Berth B01');
    expect(label).toContain('Vessel berthed');
    expect(label).toContain('MSC GULSUN');
  });

  it('reports status in words, not raw enums', () => {
    expect(comp.statusLabel('FREE')).toBe('Available');
    expect(comp.statusLabel('BERTHED')).toBe('Vessel berthed');
    expect(comp.statusLabel('MAINTENANCE')).toBe('Under maintenance');
    expect(comp.craneLabel('GANTRY')).toBe('Gantry crane');
    expect(comp.craneLabel('NONE')).toBe('No crane');
  });

  it('takes a berth out of the tab order when filtered out', () => {
    fixture.componentRef.setInput('berths', [
      berth({ id: 'a', code: 'B01', status: 'FREE' }),
      berth({ id: 'b', code: 'B02', status: 'MAINTENANCE' }),
    ]);
    fixture.detectChanges();
    comp.statusFilter.set('FREE');
    fixture.detectChanges();
    const tabindexes = Array.from<Element>(
      fixture.nativeElement.querySelectorAll('g[role="button"]')
    ).map((g) => g.getAttribute('tabindex'));
    expect(tabindexes).toContain('0');
    expect(tabindexes).toContain('-1');
  });
});
