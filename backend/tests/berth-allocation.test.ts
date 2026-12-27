import { BerthAllocationService } from '@port-management/backend/services/berth-allocation.service';
import { VesselCall, Berth, ShippingLine, Vessel } from '@port-management/backend/models/index';
import mongoose from 'mongoose';
import { VesselCallStatus, VesselType, BerthStatus, TimeWindow } from '@port-management/shared';

describe('BerthAllocationService', () => {
  let testVessel: any;
  let testBerths: any[];
  let testShippingLine: any;

  beforeEach(async () => {
    // Create test data
    testShippingLine = await ShippingLine.create({
      name: 'Test Shipping Line',
      code: 'TSL',
      contactEmail: 'test@tsl.com',
      preferredBerthIds: [],
    });

    testVessel = await Vessel.create({
      imo: '1234567',
      name: 'TEST VESSEL',
      loa: 300,
      beam: 40,
      draft: 14,
      type: VesselType.CONTAINER,
      operatorId: testShippingLine._id,
    });

    testBerths = await Berth.insertMany([
      {
        code: 'B01',
        name: 'Berth 1',
        length: 350,
        maxDraft: 15,
        craneProfile: 'GANTRY',
        coordinates: { lat: 0, lng: 0 },
        status: BerthStatus.FREE,
      },
      {
        code: 'B02',
        name: 'Berth 2',
        length: 400,
        maxDraft: 16,
        craneProfile: 'GANTRY',
        coordinates: { lat: 0, lng: 0 },
        status: BerthStatus.FREE,
      },
      {
        code: 'B03',
        name: 'Berth 3',
        length: 250,
        maxDraft: 12,
        craneProfile: 'MOBILE',
        coordinates: { lat: 0, lng: 0 },
        status: BerthStatus.FREE,
      },
    ]);
  });

  afterEach(async () => {
    await Promise.all([
      VesselCall.deleteMany({}),
      Berth.deleteMany({}),
      Vessel.deleteMany({}),
      ShippingLine.deleteMany({}),
    ]);
  });

  const createTideWindow = (start: Date, end: Date): TimeWindow => ({
    start,
    end,
  });

  describe('suggestAllocation', () => {
    it('should find feasible berth for compatible vessel', async () => {
      const call = await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T08:00:00Z'),
          new Date('2024-01-16T12:00:00Z')
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      expect(suggestion.feasible).toBe(true);
      expect(suggestion.assignedBerthId).toBeDefined();
      expect(suggestion.assignedWindow).toBeDefined();
    });

    it('should reject vessel too large for all berths', async () => {
      const largeVessel = await Vessel.create({
        imo: '7654321',
        name: 'LARGE VESSEL',
        loa: 500, // Larger than any berth
        beam: 60,
        draft: 15,
        type: VesselType.CONTAINER,
        operatorId: testShippingLine._id,
      });

      const call = await VesselCall.create({
        vesselId: largeVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T08:00:00Z'),
          new Date('2024-01-16T12:00:00Z')
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      expect(suggestion.feasible).toBe(false);
      expect(suggestion.reason).toContain('No compatible berths');
    });

    it('should reject container vessel for non-GANTRY berth', async () => {
      // Only MOBILE berth available
      await Berth.deleteMany({});
      await Berth.create({
        code: 'B04',
        name: 'Berth 4',
        length: 400,
        maxDraft: 16,
        craneProfile: 'MOBILE',
        coordinates: { lat: 0, lng: 0 },
        status: BerthStatus.FREE,
      });

      const call = await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T08:00:00Z'),
          new Date('2024-01-16T12:00:00Z')
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      expect(suggestion.feasible).toBe(false);
      expect(suggestion.reason).toContain('crane profile');
    });

    it('should avoid conflicting assignments', async () => {
      // Create an existing confirmed call on B01
      await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        assignedBerthId: testBerths[0]._id,
        assignedWindow: {
          start: new Date('2024-01-15T10:00:00Z'),
          end: new Date('2024-01-16T10:00:00Z'),
        },
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T08:00:00Z'),
          new Date('2024-01-16T12:00:00Z')
        ),
        status: VesselCallStatus.CONFIRMED,
      });

      // New call with overlapping window
      const call = await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T14:00:00Z'),
        requestedETD: new Date('2024-01-16T14:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T12:00:00Z'),
          new Date('2024-01-16T16:00:00Z')
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      // Should assign to B02 instead of B01
      expect(suggestion.feasible).toBe(true);
      expect(suggestion.assignedBerthId).toBe(testBerths[1]._id.toString());
    });

    it('should respect tide window constraints', async () => {
      const call = await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T10:00:00Z'),
          new Date('2024-01-15T12:00:00Z') // Only 2 hours - too short for 24h call
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      expect(suggestion.feasible).toBe(false);
    });

    it('should prefer shipping line preferred berths', async () => {
      // Update shipping line to prefer B02
      await ShippingLine.findByIdAndUpdate(testShippingLine._id, {
        preferredBerthIds: [testBerths[1]._id],
      });

      const call = await VesselCall.create({
        vesselId: testVessel._id,
        shippingLineId: testShippingLine._id,
        requestedETA: new Date('2024-01-15T10:00:00Z'),
        requestedETD: new Date('2024-01-16T10:00:00Z'),
        priority: 3,
        tideWindow: createTideWindow(
          new Date('2024-01-15T08:00:00Z'),
          new Date('2024-01-16T12:00:00Z')
        ),
        status: VesselCallStatus.REQUESTED,
      });

      const populatedCall = await VesselCall.findById(call._id)
        .populate('vesselId')
        .populate('shippingLineId')
        .lean();

      const suggestion = await BerthAllocationService.suggestAllocation(populatedCall);

      expect(suggestion.feasible).toBe(true);
      expect(suggestion.assignedBerthId).toBe(testBerths[1]._id.toString());
    });
  });

  describe('optimizeAll', () => {
    it('should optimize multiple calls', async () => {
      // Create multiple requested calls
      const calls = await VesselCall.insertMany([
        {
          vesselId: testVessel._id,
          shippingLineId: testShippingLine._id,
          requestedETA: new Date('2024-01-15T10:00:00Z'),
          requestedETD: new Date('2024-01-16T10:00:00Z'),
          priority: 3,
          tideWindow: createTideWindow(
            new Date('2024-01-15T08:00:00Z'),
            new Date('2024-01-16T12:00:00Z')
          ),
          status: VesselCallStatus.REQUESTED,
        },
        {
          vesselId: testVessel._id,
          shippingLineId: testShippingLine._id,
          requestedETA: new Date('2024-01-16T12:00:00Z'),
          requestedETD: new Date('2024-01-17T12:00:00Z'),
          priority: 4,
          tideWindow: createTideWindow(
            new Date('2024-01-16T10:00:00Z'),
            new Date('2024-01-17T14:00:00Z')
          ),
          status: VesselCallStatus.REQUESTED,
        },
      ]);

      const result = await BerthAllocationService.optimizeAll();

      expect(result.optimized).toBeGreaterThan(0);
      expect(result.failed).toBe(0);

      // Verify calls were updated
      const updatedCalls = await VesselCall.find({ _id: { $in: calls.map((c) => c._id) } });
      for (const call of updatedCalls) {
        expect(call.status).toBe(VesselCallStatus.CONFIRMED);
        expect(call.assignedBerthId).toBeDefined();
        expect(call.assignedWindow).toBeDefined();
      }
    });

    it('should handle conflicting calls gracefully', async () => {
      // Create many calls for same time window - more than berths
      const callsData = [];
      for (let i = 0; i < 5; i++) {
        callsData.push({
          vesselId: testVessel._id,
          shippingLineId: testShippingLine._id,
          requestedETA: new Date('2024-01-15T10:00:00Z'),
          requestedETD: new Date('2024-01-16T10:00:00Z'),
          priority: 3,
          tideWindow: createTideWindow(
            new Date('2024-01-15T08:00:00Z'),
            new Date('2024-01-16T12:00:00Z')
          ),
          status: VesselCallStatus.REQUESTED,
        });
      }

      await VesselCall.insertMany(callsData);

      const result = await BerthAllocationService.optimizeAll();

      // Should optimize some, fail others
      expect(result.optimized + result.failed).toBe(5);
      expect(result.conflicts.length).toBeGreaterThan(0);
    });
  });
});