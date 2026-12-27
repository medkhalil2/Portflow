import { Router, Response } from 'express';
import { z } from 'zod';
import { VesselCall, Vessel, Berth } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize, requireShippingLineAccess } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole, VesselCallStatus, BerthAllocationSuggestion, VesselCallWithDetails } from '@port-management/shared';
import { BerthAllocationService } from '../services/berth-allocation.service.js';
import { assignCallToBerth } from '../services/berth-booking.service.js';
import { ShippingLine } from '../models/index.js';
import { queryString, parsePage, parseLimit, parseDate } from '../middleware/sanitize.js';

const router = Router();

const createVesselCallSchema = z.object({
  vesselId: z.string(),
  shippingLineId: z.string().optional(),
  requestedETA: z.string().datetime(),
  requestedETD: z.string().datetime(),
  priority: z.number().min(1).max(5).default(3),
  tideWindow: z.object({
    earliest: z.string().datetime(),
    latest: z.string().datetime(),
  }),
});

const updateVesselCallSchema = z.object({
  requestedETA: z.string().datetime().optional(),
  requestedETD: z.string().datetime().optional(),
  priority: z.number().min(1).max(5).optional(),
  tideWindow: z.object({
    earliest: z.string().datetime(),
    latest: z.string().datetime(),
  }).optional(),
});

const assignBerthSchema = z.object({
  berthId: z.string(),
  windowStart: z.string().datetime(),
  windowEnd: z.string().datetime(),
});

const statusTransitionSchema = z.object({
  status: z.enum(['CONFIRMED', 'BERTHED', 'DEPARTED', 'CANCELLED']),
});

// All routes require authentication
router.use(authenticate);

// GET /api/vessel-calls - List vessel calls with filters
router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const pageNum = parsePage(req.query.page);
    const limitNum = parseLimit(req.query.limit);

    const status = queryString(req.query.status);
    const vesselId = queryString(req.query.vesselId);
    const berthId = queryString(req.query.berthId);
    const shippingLineId = queryString(req.query.shippingLineId);
    const dateFrom = parseDate(req.query.dateFrom);
    const dateTo = parseDate(req.query.dateTo);

    const filter: Record<string, unknown> = {};

    // Role-based filtering
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      filter.shippingLineId = req.user!.shippingLineId;
    } else if (shippingLineId) {
      filter.shippingLineId = shippingLineId;
    }

    if (status) filter.status = status;
    if (vesselId) filter.vesselId = vesselId;
    if (berthId) filter.assignedBerthId = berthId;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = dateFrom;
      if (dateTo) range.$lte = dateTo;
      filter.requestedETA = range;
    }

    // Sort field is whitelisted so an arbitrary query param cannot sort on an
    // unindexed field (or inject a key) — anything else falls back to ETA.
    const SORTABLE = ['requestedETA', 'requestedETD', 'priority', 'status', 'createdAt', 'updatedAt'];
    const requestedSort = queryString(req.query.sortBy) ?? 'requestedETA';
    const sortField = SORTABLE.includes(requestedSort) ? requestedSort : 'requestedETA';
    const sort: Record<string, 1 | -1> = {
      [sortField]: queryString(req.query.sortOrder) === 'desc' ? -1 : 1,
    };

    const [data, total] = await Promise.all([
      VesselCall.find(filter)
        .populate('vesselId', 'name imo loa beam draft type')
        .populate('shippingLineId', 'name code')
        .populate('assignedBerthId', 'code name length maxDraft')
        .sort(sort)
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      VesselCall.countDocuments(filter),
    ]);

    res.json({
      data: data.map((call) => ({
        id: call._id.toString(),
        vessel: call.vesselId,
        shippingLine: call.shippingLineId,
        requestedETA: call.requestedETA,
        requestedETD: call.requestedETD,
        assignedBerth: call.assignedBerthId
          ? {
              id: (call.assignedBerthId as any)._id.toString(),
              code: (call.assignedBerthId as any).code,
              name: (call.assignedBerthId as any).name,
              length: (call.assignedBerthId as any).length,
              maxDraft: (call.assignedBerthId as any).maxDraft,
            }
          : null,
        assignedWindow: call.assignedWindow,
        actualETA: call.actualETA,
        actualETD: call.actualETD,
        status: call.status,
        priority: call.priority,
        tideWindow: call.tideWindow,
        createdAt: call.createdAt,
        updatedAt: call.updatedAt,
      })),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  })
);

// GET /api/vessel-calls/:id - Get vessel call details
router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const call = await VesselCall.findById(req.params.id)
      .populate('vesselId', 'name imo loa beam draft type')
      .populate('shippingLineId', 'name code contactEmail')
      .populate('assignedBerthId', 'code name length maxDraft craneProfile coordinates')
      .lean();

    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    // Check access. `shippingLineId` is populated here, so read the id
    // defensively — a dangling reference resolves to null and `._id` threw.
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      const owner = call.shippingLineId as any;
      const ownerId = owner ? (owner._id ?? owner).toString() : null;
      if (!ownerId || ownerId !== req.user!.shippingLineId?.toString()) {
        throw new AppError(403, 'Access denied to this vessel call', 'FORBIDDEN');
      }
    }

    // Get conflicting calls if assigned (assignedWindow is a single object, not an array)
    let conflicts: any[] = [];
    if (call.assignedBerthId && call.assignedWindow) {
      conflicts = await VesselCall.find({
        _id: { $ne: call._id },
        assignedBerthId: call.assignedBerthId._id,
        status: { $in: ['CONFIRMED', 'BERTHED'] },
        'assignedWindow.start': { $lt: call.assignedWindow!.end },
        'assignedWindow.end': { $gt: call.assignedWindow!.start },
      })
        .populate('vesselId', 'name imo')
        .lean();
    }

    res.json({
      data: {
        id: call._id.toString(),
        vessel: call.vesselId,
        shippingLine: call.shippingLineId,
        requestedETA: call.requestedETA,
        requestedETD: call.requestedETD,
        assignedBerth: call.assignedBerthId
          ? {
              id: (call.assignedBerthId as any)._id.toString(),
              code: (call.assignedBerthId as any).code,
              name: (call.assignedBerthId as any).name,
              length: (call.assignedBerthId as any).length,
              maxDraft: (call.assignedBerthId as any).maxDraft,
              craneProfile: (call.assignedBerthId as any).craneProfile,
              coordinates: (call.assignedBerthId as any).coordinates,
            }
          : null,
        assignedWindow: call.assignedWindow,
        actualETA: call.actualETA,
        actualETD: call.actualETD,
        status: call.status,
        priority: call.priority,
        tideWindow: call.tideWindow,
        conflicts: conflicts.map((c) => ({
          id: c._id.toString(),
          vessel: c.vesselId,
          assignedWindow: c.assignedWindow,
        })),
        createdAt: call.createdAt,
        updatedAt: call.updatedAt,
      },
    });
  })
);

// POST /api/vessel-calls - Create vessel call (Shipping Agent)
router.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = createVesselCallSchema.parse(req.body);

    // Determine shippingLineId based on role
    let shippingLineId: string;
    if (req.user!.role === UserRole.PORT_OPS) {
      if (!data.shippingLineId) {
        throw new AppError(400, 'shippingLineId required for Port Ops', 'MISSING_SHIPPING_LINE');
      }
      shippingLineId = data.shippingLineId;
    } else {
      shippingLineId = req.user!.shippingLineId!.toString();
    }

    // Verify vessel exists and belongs to shipping line
    const vessel = await Vessel.findById(data.vesselId);
    if (!vessel) {
      throw new AppError(404, 'Vessel not found', 'VESSEL_NOT_FOUND');
    }

    if (vessel.operatorId.toString() !== shippingLineId) {
      throw new AppError(403, 'Vessel does not belong to this shipping line', 'VESSEL_MISMATCH');
    }

    // Validate dates
    const requestedETA = new Date(data.requestedETA);
    const requestedETD = new Date(data.requestedETD);
    const tideEarliest = new Date(data.tideWindow.earliest);
    const tideLatest = new Date(data.tideWindow.latest);

    if (requestedETD <= requestedETA) {
      throw new AppError(400, 'ETD must be after ETA', 'INVALID_DATES');
    }
    if (tideLatest <= tideEarliest) {
      throw new AppError(400, 'Tide window latest must be after earliest', 'INVALID_TIDE_WINDOW');
    }
    if (requestedETA < tideEarliest || requestedETD > tideLatest) {
      throw new AppError(400, 'Requested window must be within tide window', 'TIDE_WINDOW_VIOLATION');
    }

    const vesselCall = await VesselCall.create({
      vesselId: data.vesselId,
      shippingLineId,
      requestedETA,
      requestedETD,
      priority: data.priority,
      tideWindow: {
        earliest: tideEarliest,
        latest: tideLatest,
      },
      status: VesselCallStatus.REQUESTED,
    });

    await vesselCall.populate([
      { path: 'vesselId', select: 'name imo loa beam draft type' },
      { path: 'shippingLineId', select: 'name code' },
    ]);

    res.status(201).json({
      id: vesselCall._id.toString(),
      vessel: vesselCall.vesselId,
      shippingLine: vesselCall.shippingLineId,
      requestedETA: vesselCall.requestedETA,
      requestedETD: vesselCall.requestedETD,
      assignedBerth: null,
      assignedWindow: null,
      actualETA: null,
      actualETD: null,
      status: vesselCall.status,
      priority: vesselCall.priority,
      tideWindow: vesselCall.tideWindow,
      createdAt: vesselCall.createdAt,
      updatedAt: vesselCall.updatedAt,
    });
  })
);

// PATCH /api/vessel-calls/:id - Update vessel call (before assignment)
router.patch(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const call = await VesselCall.findById(req.params.id);
    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    // Check access
    if (
      req.user!.role === UserRole.SHIPPING_AGENT &&
      call.shippingLineId.toString() !== req.user!.shippingLineId?.toString()
    ) {
      throw new AppError(403, 'Access denied to this vessel call', 'FORBIDDEN');
    }

    // Only allow updates if not yet confirmed/berthed
    if (![VesselCallStatus.REQUESTED, VesselCallStatus.CANCELLED].includes(call.status as any)) {
      throw new AppError(409, 'Cannot update vessel call in current status', 'INVALID_STATUS');
    }

    const data = updateVesselCallSchema.parse(req.body);

    if (data.requestedETA || data.requestedETD || data.tideWindow) {
      const requestedETA = data.requestedETA ? new Date(data.requestedETA) : call.requestedETA;
      const requestedETD = data.requestedETD ? new Date(data.requestedETD) : call.requestedETD;
      const currentEarly = new Date(call.tideWindow.earliest || call.tideWindow.start!);
      const currentLate = new Date(call.tideWindow.latest || call.tideWindow.end!);
      const tideEarliest = data.tideWindow ? new Date(data.tideWindow.earliest) : currentEarly;
      const tideLatest = data.tideWindow ? new Date(data.tideWindow.latest) : currentLate;

      if (requestedETD <= requestedETA) {
        throw new AppError(400, 'ETD must be after ETA', 'INVALID_DATES');
      }
      if (tideLatest <= tideEarliest) {
        throw new AppError(400, 'Tide window latest must be after earliest', 'INVALID_TIDE_WINDOW');
      }
      if (requestedETA < tideEarliest || requestedETD > tideLatest) {
        throw new AppError(400, 'Requested window must be within tide window', 'TIDE_WINDOW_VIOLATION');
      }

      call.requestedETA = requestedETA;
      call.requestedETD = requestedETD;
      call.tideWindow = {
        earliest: tideEarliest,
        latest: tideLatest,
        start: tideEarliest,
        end: tideLatest,
      };
    }

    if (data.priority) call.priority = data.priority;

    await call.save();
    await call.populate([
      { path: 'vesselId', select: 'name imo loa beam draft type' },
      { path: 'shippingLineId', select: 'name code' },
    ]);

    res.json({
      id: call._id.toString(),
      vessel: call.vesselId,
      shippingLine: call.shippingLineId,
      requestedETA: call.requestedETA,
      requestedETD: call.requestedETD,
      assignedBerth: call.assignedBerthId ? { id: call.assignedBerthId.toString() } : null,
      assignedWindow: call.assignedWindow,
      actualETA: call.actualETA,
      actualETD: call.actualETD,
      status: call.status,
      priority: call.priority,
      tideWindow: call.tideWindow,
      createdAt: call.createdAt,
      updatedAt: call.updatedAt,
    });
  })
);

// POST /api/vessel-calls/:id/suggest - Get berth allocation suggestion
router.post(
  '/:id/suggest',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // `shippingLineId` must be populated: the allocation scorer reads
    // `shippingLine.preferredBerthIds`, which is undefined on a bare ObjectId,
    // so the preferred-berth bonus was silently never applied.
    const call = await VesselCall.findById(req.params.id)
      .populate('vesselId', 'name imo loa beam draft type')
      .populate('shippingLineId', 'name code preferredBerthIds')
      .lean();

    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    // Check access
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      const owner = call.shippingLineId as any;
      const ownerId = owner ? (owner._id ?? owner).toString() : null;
      if (!ownerId || ownerId !== req.user!.shippingLineId?.toString()) {
        throw new AppError(403, 'Access denied', 'FORBIDDEN');
      }
    }

    if (call.status !== VesselCallStatus.REQUESTED) {
      throw new AppError(409, 'Can only suggest for REQUESTED calls', 'INVALID_STATUS');
    }

    if (!call.vesselId) {
      throw new AppError(409, 'Vessel details are missing for this call', 'VESSEL_MISSING');
    }

    const suggestion = await BerthAllocationService.suggestAllocation(call as any);
    res.json(suggestion);
  })
);

// PATCH /api/vessel-calls/:id/assign - Assign berth (Port Ops only)
router.patch(
  '/:id/assign',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const call = await VesselCall.findById(req.params.id)
      .populate('vesselId', 'name imo loa beam draft type')
      .lean();

    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    if (call.status !== VesselCallStatus.REQUESTED) {
      throw new AppError(409, 'Can only assign REQUESTED calls', 'INVALID_STATUS');
    }

    const data = assignBerthSchema.parse(req.body);

    // Verify berth exists
    const berth = await Berth.findById(data.berthId);
    if (!berth) {
      throw new AppError(404, 'Berth not found', 'BERTH_NOT_FOUND');
    }
    if (berth.status === 'MAINTENANCE') {
      throw new AppError(409, 'Berth is under maintenance', 'BERTH_UNAVAILABLE');
    }

    // Verify vessel fits berth
    const vessel = call.vesselId as any;
    if (vessel.loa > berth.length) {
      throw new AppError(400, `Vessel LOA (${vessel.loa}m) exceeds berth length (${berth.length}m)`, 'VESSEL_TOO_LONG');
    }
    if (vessel.draft > berth.maxDraft) {
      throw new AppError(400, `Vessel draft (${vessel.draft}m) exceeds berth max draft (${berth.maxDraft}m)`, 'VESSEL_TOO_DEEP');
    }
    if (vessel.type === 'CONTAINER' && berth.craneProfile !== 'GANTRY') {
      throw new AppError(400, 'Container vessels require GANTRY crane profile', 'CRANE_MISMATCH');
    }

    const windowStart = new Date(data.windowStart);
    const windowEnd = new Date(data.windowEnd);

    if (windowEnd <= windowStart) {
      throw new AppError(400, 'Window end must be after start', 'INVALID_WINDOW');
    }
    const tideEarly = new Date((call.tideWindow as any).earliest || (call.tideWindow as any).start);
    const tideLate = new Date((call.tideWindow as any).latest || (call.tideWindow as any).end);
    if (windowStart < tideEarly || windowEnd > tideLate) {
      throw new AppError(400, 'Assigned window must be within tide window', 'TIDE_WINDOW_VIOLATION');
    }

    // The conflict check and the write run together under the berth lock, so two
    // simultaneous assignments to overlapping windows cannot both succeed.
    const updatedCall = await assignCallToBerth(call._id, berth._id, windowStart, windowEnd);

    // Emit WebSocket events
    const io = req.app.get('io');
    if (io) {
      io.to('berths').emit('berth:status', {
        berthId: berth._id.toString(),
        status: 'OCCUPIED',
        vesselCallId: updatedCall._id.toString(),
        vesselName: vessel.name,
        timestamp: new Date().toISOString(),
      });

      io.to(`shipping-line:${call.shippingLineId.toString()}`).emit('call:updated', {
        callId: updatedCall._id.toString(),
        status: VesselCallStatus.CONFIRMED,
        assignedBerthId: berth._id.toString(),
        assignedWindow: { start: windowStart, end: windowEnd },
        timestamp: new Date().toISOString(),
      });

      io.to('ops').emit('call:updated', {
        callId: updatedCall._id.toString(),
        status: VesselCallStatus.CONFIRMED,
        assignedBerthId: berth._id.toString(),
        assignedWindow: { start: windowStart, end: windowEnd },
        timestamp: new Date().toISOString(),
      });
    }

    res.json({
      id: updatedCall._id.toString(),
      vessel: updatedCall.vesselId,
      shippingLine: updatedCall.shippingLineId,
      requestedETA: updatedCall.requestedETA,
      requestedETD: updatedCall.requestedETD,
      assignedBerth: updatedCall.assignedBerthId
        ? {
            id: (updatedCall.assignedBerthId as any)._id.toString(),
            code: (updatedCall.assignedBerthId as any).code,
            name: (updatedCall.assignedBerthId as any).name,
            length: (updatedCall.assignedBerthId as any).length,
            maxDraft: (updatedCall.assignedBerthId as any).maxDraft,
          }
        : null,
      assignedWindow: updatedCall.assignedWindow,
      actualETA: updatedCall.actualETA,
      actualETD: updatedCall.actualETD,
      status: updatedCall.status,
      priority: updatedCall.priority,
      tideWindow: updatedCall.tideWindow,
      createdAt: updatedCall.createdAt,
      updatedAt: updatedCall.updatedAt,
    });
  })
);

// PATCH /api/vessel-calls/:id/status - Update status (Port Ops only)
router.patch(
  '/:id/status',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const call = await VesselCall.findById(req.params.id)
      .populate('vesselId', 'name imo')
      .lean();

    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    const data = statusTransitionSchema.parse(req.body);

    // Validate status transitions
    const validTransitions: Record<VesselCallStatus, VesselCallStatus[]> = {
      [VesselCallStatus.REQUESTED]: [VesselCallStatus.CONFIRMED, VesselCallStatus.CANCELLED],
      [VesselCallStatus.CONFIRMED]: [VesselCallStatus.BERTHED, VesselCallStatus.CANCELLED],
      [VesselCallStatus.BERTHED]: [VesselCallStatus.DEPARTED],
      [VesselCallStatus.DEPARTED]: [],
      [VesselCallStatus.CANCELLED]: [],
    };

    const currentStatus = call.status as VesselCallStatus;
    if (!validTransitions[currentStatus]?.includes(data.status)) {
      throw new AppError(400, `Invalid status transition from ${call.status} to ${data.status}`, 'INVALID_TRANSITION');
    }

    const update: Record<string, unknown> = { status: data.status };
    const now = new Date();

    if (data.status === VesselCallStatus.BERTHED && !call.actualETA) {
      update.actualETA = now;
    }
    if (data.status === VesselCallStatus.DEPARTED && !call.actualETD) {
      update.actualETD = now;
    }

    // Guarded on the status read above so a concurrent transition (e.g. the
    // status automation job) is rejected rather than silently overwritten.
    const updatedCall = await VesselCall.findOneAndUpdate(
      { _id: call._id, status: currentStatus },
      { $set: update },
      { new: true, runValidators: true }
    )
      .populate('vesselId', 'name imo loa beam draft type')
      .populate('shippingLineId', 'name code')
      .populate('assignedBerthId', 'code name length maxDraft');

    if (!updatedCall) {
      throw new AppError(409, 'Vessel call status changed, please retry', 'INVALID_STATUS');
    }

    // Emit WebSocket events. The call-updated events must go out whether or not a
    // berth is assigned (e.g. cancelling a REQUESTED call), and a cancelled call
    // frees its berth rather than occupying it.
    const io = req.app.get('io');
    if (io) {
      const timestamp = new Date().toISOString();
      const berthId = call.assignedBerthId?.toString();

      if (berthId) {
        const releasesBerth = data.status === VesselCallStatus.DEPARTED || data.status === VesselCallStatus.CANCELLED;
        io.to('berths').emit('berth:status', {
          berthId,
          status: releasesBerth ? 'FREE' : 'OCCUPIED',
          vesselCallId: updatedCall._id.toString(),
          vesselName: (call.vesselId as any).name,
          timestamp,
        });
      }

      const callUpdated = {
        callId: updatedCall._id.toString(),
        status: data.status,
        assignedBerthId: berthId,
        assignedWindow: updatedCall.assignedWindow,
        timestamp,
      };
      io.to(`shipping-line:${call.shippingLineId.toString()}`).emit('call:updated', callUpdated);
      io.to('ops').emit('call:updated', callUpdated);
    }

    res.json({
      id: updatedCall._id.toString(),
      vessel: updatedCall.vesselId,
      shippingLine: updatedCall.shippingLineId,
      requestedETA: updatedCall.requestedETA,
      requestedETD: updatedCall.requestedETD,
      assignedBerth: updatedCall.assignedBerthId
        ? {
            id: (updatedCall.assignedBerthId as any)._id.toString(),
            code: (updatedCall.assignedBerthId as any).code,
            name: (updatedCall.assignedBerthId as any).name,
            length: (updatedCall.assignedBerthId as any).length,
            maxDraft: (updatedCall.assignedBerthId as any).maxDraft,
          }
        : null,
      assignedWindow: updatedCall.assignedWindow,
      actualETA: updatedCall.actualETA,
      actualETD: updatedCall.actualETD,
      status: updatedCall.status,
      priority: updatedCall.priority,
      tideWindow: updatedCall.tideWindow,
      createdAt: updatedCall.createdAt,
      updatedAt: updatedCall.updatedAt,
    });
  })
);

// POST /api/vessel-calls/optimize - Batch optimize all calls (Port Ops only)
router.post(
  '/optimize',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await BerthAllocationService.optimizeAll();
    res.json(result);
  })
);

// DELETE /api/vessel-calls/:id
router.delete(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const call = await VesselCall.findById(req.params.id);
    if (!call) {
      throw new AppError(404, 'Vessel call not found', 'NOT_FOUND');
    }

    // Check access
    if (
      req.user!.role === UserRole.SHIPPING_AGENT &&
      call.shippingLineId.toString() !== req.user!.shippingLineId?.toString()
    ) {
      throw new AppError(403, 'Access denied', 'FORBIDDEN');
    }

    // Only allow deletion if REQUESTED or CANCELLED
    if (![VesselCallStatus.REQUESTED, VesselCallStatus.CANCELLED].includes(call.status as any)) {
      throw new AppError(409, 'Cannot delete vessel call in current status', 'INVALID_STATUS');
    }

    await call.deleteOne();
    res.json({ message: 'Vessel call deleted' });
  })
);

export default router;