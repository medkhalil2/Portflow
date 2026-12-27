import { bucketOccupancyByDay, buildUtilizationReport } from '@port-management/backend/services/utilization.service';
import { ShippingLine, Vessel, Berth, VesselCall } from '@port-management/backend/models/index';

const H = 60 * 60 * 1000;
const d = (iso: string) => new Date(iso);

describe('bucketOccupancyByDay', () => {
  it('splits a multi-day span at UTC midnight, whatever the server time zone', () => {
    const result = bucketOccupancyByDay(
      [{ berthId: 'B1', start: d('2026-03-05T20:00:00Z'), end: d('2026-03-06T06:00:00Z') }],
      d('2026-03-01T00:00:00Z'),
      d('2026-03-31T00:00:00Z')
    );
    const days = result.get('B1')!;
    expect([...days.keys()]).toEqual(['2026-03-05', '2026-03-06']);
    expect(days.get('2026-03-05')!.occupiedMs).toBe(4 * H);
    expect(days.get('2026-03-06')!.occupiedMs).toBe(6 * H);
  });

  it('clips spans to the report range', () => {
    const result = bucketOccupancyByDay(
      [{ berthId: 'B1', start: d('2026-03-01T00:00:00Z'), end: d('2026-03-10T00:00:00Z') }],
      d('2026-03-04T12:00:00Z'),
      d('2026-03-05T12:00:00Z')
    );
    const days = result.get('B1')!;
    expect(days.get('2026-03-04')!.occupiedMs).toBe(12 * H);
    expect(days.get('2026-03-05')!.occupiedMs).toBe(12 * H);
    expect(days.size).toBe(2);
  });

  it('ignores spans outside the range and counts calls per day', () => {
    const result = bucketOccupancyByDay(
      [
        { berthId: 'B1', start: d('2026-02-01T00:00:00Z'), end: d('2026-02-02T00:00:00Z') },
        { berthId: 'B1', start: d('2026-03-05T01:00:00Z'), end: d('2026-03-05T02:00:00Z') },
        { berthId: 'B1', start: d('2026-03-05T03:00:00Z'), end: d('2026-03-05T04:00:00Z') },
      ],
      d('2026-03-01T00:00:00Z'),
      d('2026-03-31T00:00:00Z')
    );
    const days = result.get('B1')!;
    expect(days.size).toBe(1);
    expect(days.get('2026-03-05')).toEqual({ occupiedMs: 2 * H, calls: 2 });
  });
});

describe('buildUtilizationReport', () => {
  it('reports only assigned calls overlapping the range, for one berth when asked', async () => {
    const line = await ShippingLine.create({ name: 'L', code: 'LL', contactEmail: 'a@b.co' });
    const vessel = await Vessel.create({
      imo: '7654321', name: 'V', loa: 100, beam: 20, draft: 8, type: 'TANKER', operatorId: line._id,
    });
    const [b1, b2] = await Berth.insertMany([
      { code: 'B01', name: 'One', length: 200, maxDraft: 12, craneProfile: 'NONE', coordinates: { lat: 0, lng: 0 } },
      { code: 'B02', name: 'Two', length: 200, maxDraft: 12, craneProfile: 'NONE', coordinates: { lat: 0, lng: 0 } },
    ]);
    const base = {
      vesselId: vessel._id,
      shippingLineId: line._id,
      requestedETA: d('2026-03-05T00:00:00Z'),
      requestedETD: d('2026-03-06T00:00:00Z'),
      tideWindow: { earliest: d('2026-03-01T00:00:00Z'), latest: d('2026-03-31T00:00:00Z') },
    };
    await VesselCall.create([
      { ...base, status: 'DEPARTED', assignedBerthId: b1._id, assignedWindow: { start: d('2026-03-05T00:00:00Z'), end: d('2026-03-05T12:00:00Z') } },
      { ...base, status: 'CONFIRMED', assignedBerthId: b2._id, assignedWindow: { start: d('2026-03-05T00:00:00Z'), end: d('2026-03-05T06:00:00Z') } },
      { ...base, status: 'CANCELLED', assignedBerthId: b1._id, assignedWindow: { start: d('2026-03-05T12:00:00Z'), end: d('2026-03-06T00:00:00Z') } },
      { ...base, status: 'DEPARTED', assignedBerthId: b1._id, assignedWindow: { start: d('2026-01-01T00:00:00Z'), end: d('2026-01-02T00:00:00Z') } },
    ]);

    const range: [Date, Date] = [d('2026-03-01T00:00:00Z'), d('2026-03-31T00:00:00Z')];
    const all = await buildUtilizationReport(...range);
    expect(all.map((r) => [r.berthCode, r.date, r.occupiedHours])).toEqual([
      ['B01', '2026-03-05', 12],
      ['B02', '2026-03-05', 6],
    ]);

    const one = await buildUtilizationReport(...range, b2._id.toString());
    expect(one.map((r) => r.berthCode)).toEqual(['B02']);
  });
});
