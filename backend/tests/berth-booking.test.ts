import { assignCallToBerth } from '@port-management/backend/services/berth-booking.service';
import { BerthAllocationService } from '@port-management/backend/services/berth-allocation.service';
import { ShippingLine, Vessel, Berth, VesselCall } from '@port-management/backend/models/index';

const d = (iso: string) => new Date(iso);

async function seed(callCount: number) {
  const line = await ShippingLine.create({ name: 'L', code: 'LL', contactEmail: 'a@b.co' });
  const vessel = await Vessel.create({
    imo: '7654321', name: 'V', loa: 100, beam: 20, draft: 8, type: 'TANKER', operatorId: line._id,
  });
  const berth = await Berth.create({
    code: 'B01', name: 'One', length: 200, maxDraft: 12, craneProfile: 'NONE', coordinates: { lat: 0, lng: 0 },
  });
  const calls = await VesselCall.create(
    Array.from({ length: callCount }, () => ({
      vesselId: vessel._id,
      shippingLineId: line._id,
      requestedETA: d('2026-03-05T00:00:00Z'),
      requestedETD: d('2026-03-05T10:00:00Z'),
      tideWindow: { earliest: d('2026-03-01T00:00:00Z'), latest: d('2026-03-31T00:00:00Z') },
    }))
  );
  return { berth, calls };
}

describe('berth booking under concurrency', () => {
  it('lets only one of several simultaneous overlapping assignments succeed', async () => {
    const { berth, calls } = await seed(5);

    const results = await Promise.allSettled(
      calls.map((c, i) =>
        // staggered, overlapping windows: every pair overlaps
        assignCallToBerth(c._id, berth._id, d(`2026-03-05T0${i}:00:00Z`), d(`2026-03-05T1${i}:00:00Z`))
      )
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) {
      expect(r.reason.code).toBe('BERTH_CONFLICT');
    }
    expect(await VesselCall.countDocuments({ status: 'CONFIRMED' })).toBe(1);
  });

  it('accepts non-overlapping windows concurrently and leaves the berth unlocked', async () => {
    const { berth, calls } = await seed(3);

    await Promise.all(
      calls.map((c, i) =>
        assignCallToBerth(c._id, berth._id, d(`2026-03-0${i + 1}T00:00:00Z`), d(`2026-03-0${i + 1}T10:00:00Z`))
      )
    );

    expect(await VesselCall.countDocuments({ status: 'CONFIRMED' })).toBe(3);
    const lock = await Berth.findById(berth._id).select('+lockedUntil +lockToken').lean();
    expect(lock!.lockedUntil).toBeNull();
    expect(lock!.lockToken).toBeNull();
  });

  it('optimizeAll racing a manual assignment never double-books the berth', async () => {
    const { berth, calls } = await seed(4);
    // call[0] is assigned manually while the optimizer plans the other three on the same berth
    const [manual, ...rest] = calls;

    await Promise.allSettled([
      assignCallToBerth(manual._id, berth._id, d('2026-03-05T00:00:00Z'), d('2026-03-05T10:00:00Z')),
      BerthAllocationService.optimizeAll(),
    ]);

    const confirmed = await VesselCall.find({ status: 'CONFIRMED' }).lean();
    expect(confirmed.length).toBeGreaterThanOrEqual(1);
    for (const a of confirmed) {
      for (const b of confirmed) {
        if (a._id.equals(b._id)) continue;
        const overlap = a.assignedWindow!.start < b.assignedWindow!.end && a.assignedWindow!.end > b.assignedWindow!.start;
        expect(overlap).toBe(false);
      }
    }
    expect(rest).toHaveLength(3);
  });
});
