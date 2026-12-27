import { Router } from 'express';
import { z } from 'zod';
import { Berth, VesselCall } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole, BerthStatus } from '@port-management/shared';
import { escapeRegex, queryString, parsePage, parseLimit, parseDate } from '../middleware/sanitize.js';

const router = Router();

const createBerthSchema = z.object({
  code: z.string().regex(/^B\d{2,3}$/, 'Berth code must be B followed by 2-3 digits (e.g., B01, B001)'),
  name: z.string().min(2).max(50),
  length: z.number().min(10).max(500),
  maxDraft: z.number().min(1).max(30),
  craneProfile: z.enum(['GANTRY', 'MOBILE', 'NONE']),
  coordinates: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  status: z.enum(['FREE', 'OCCUPIED', 'MAINTENANCE']).default('FREE'),
});

const updateBerthSchema = createBerthSchema.partial().omit({ code: true });

// All routes require authentication
router.use(authenticate);

// GET /api/berths - List berths
router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const pageNum = parsePage(req.query.page);
    const limitNum = parseLimit(req.query.limit);

    const status = queryString(req.query.status);
    const search = queryString(req.query.search);

    const filter: Record<string, unknown> = {};
    if (status) {
      filter.status = status;
    }
    if (search) {
      const term = escapeRegex(search);
      filter.$or = [
        { code: { $regex: term, $options: 'i' } },
        { name: { $regex: term, $options: 'i' } },
      ];
    }

    const [data, total] = await Promise.all([
      Berth.find(filter).sort({ code: 1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Berth.countDocuments(filter),
    ]);

    // Get current vessel call for each berth
    const berthIds = data.map((b) => b._id);
    const currentCalls = await VesselCall.find({
      assignedBerthId: { $in: berthIds },
      status: { $in: ['CONFIRMED', 'BERTHED'] },
    })
      .populate('vesselId', 'name imo')
      .lean();

    const callMap = new Map<string, any>();
    for (const call of currentCalls) {
      callMap.set(call.assignedBerthId!.toString(), call);
    }

    res.json({
      data: data.map((b) => {
        const call = callMap.get(b._id.toString());
        return {
          id: b._id.toString(),
          code: b.code,
          name: b.name,
          length: b.length,
          maxDraft: b.maxDraft,
          craneProfile: b.craneProfile,
          coordinates: b.coordinates,
          status: b.status,
          currentCall: call
            ? {
                id: call._id.toString(),
                vesselName: (call.vesselId as any)?.name || 'Unknown Vessel',
                vesselImo: (call.vesselId as any)?.imo || '—',
                status: call.status,
                assignedWindow: call.assignedWindow,
              }
            : null,
          createdAt: b.createdAt,
          updatedAt: b.updatedAt,
        };
      }),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  })
);

// GET /api/berths/:id
router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const berth = await Berth.findById(req.params.id).lean();
    if (!berth) {
      throw new AppError(404, 'Berth not found', 'NOT_FOUND');
    }

    // Get current call
    const currentCall = await VesselCall.findOne({
      assignedBerthId: berth._id,
      status: { $in: ['CONFIRMED', 'BERTHED'] },
    })
      .populate('vesselId', 'name imo loa beam draft type')
      .populate('shippingLineId', 'name code')
      .lean();

    // Get upcoming calls
    const upcomingCalls = await VesselCall.find({
      assignedBerthId: berth._id,
      status: { $in: ['REQUESTED', 'CONFIRMED'] },
      requestedETA: { $gte: new Date() },
    })
      .populate('vesselId', 'name imo')
      .sort({ requestedETA: 1 })
      .limit(10)
      .lean();

    res.json({
      data: {
        id: berth._id.toString(),
        code: berth.code,
        name: berth.name,
        length: berth.length,
        maxDraft: berth.maxDraft,
        craneProfile: berth.craneProfile,
        coordinates: berth.coordinates,
        status: berth.status,
        currentCall: currentCall
          ? {
              id: currentCall._id.toString(),
              vessel: currentCall.vesselId,
              shippingLine: currentCall.shippingLineId,
              status: currentCall.status,
              assignedWindow: currentCall.assignedWindow,
            }
          : null,
        upcomingCalls: upcomingCalls.map((c) => ({
          id: c._id.toString(),
          vessel: c.vesselId,
          status: c.status,
          requestedETA: c.requestedETA,
          assignedWindow: c.assignedWindow,
        })),
        createdAt: berth.createdAt,
        updatedAt: berth.updatedAt,
      },
    });
  })
);

// GET /api/berths/:id/bookings?from=&to=&exclude= (Port Ops only)
// Confirmed/berthed calls on this berth overlapping [from, to], for the booking
// calendar. `exclude` omits the call being assigned so it never conflicts with itself.
router.get(
  '/:id/bookings',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const from = parseDate(req.query.from);
    const to = parseDate(req.query.to);
    if (!from || !to || to <= from) {
      throw new AppError(400, 'from and to must be valid dates, with to after from', 'INVALID_DATE_RANGE');
    }

    const filter: Record<string, unknown> = {
      assignedBerthId: req.params.id,
      status: { $in: ['CONFIRMED', 'BERTHED'] },
      'assignedWindow.start': { $lt: to },
      'assignedWindow.end': { $gt: from },
    };
    const exclude = queryString(req.query.exclude);
    if (exclude) filter._id = { $ne: exclude };

    const calls = await VesselCall.find(filter)
      .populate('vesselId', 'name imo')
      .sort({ 'assignedWindow.start': 1 })
      .limit(200)
      .lean();

    res.json({
      data: calls.map((c) => ({
        id: c._id.toString(),
        vesselName: (c.vesselId as any)?.name ?? 'Unknown vessel',
        vesselImo: (c.vesselId as any)?.imo ?? '—',
        status: c.status,
        start: c.assignedWindow!.start,
        end: c.assignedWindow!.end,
      })),
    });
  })
);

// POST /api/berths (Port Ops only)
router.post(
  '/',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = createBerthSchema.parse(req.body);

    const existing = await Berth.findOne({ code: data.code.toUpperCase() });
    if (existing) {
      throw new AppError(409, 'Berth code already exists', 'CODE_EXISTS');
    }

    const berth = await Berth.create({
      ...data,
      code: data.code.toUpperCase(),
    });

    res.status(201).json({
      id: berth._id.toString(),
      code: berth.code,
      name: berth.name,
      length: berth.length,
      maxDraft: berth.maxDraft,
      craneProfile: berth.craneProfile,
      coordinates: berth.coordinates,
      status: berth.status,
      createdAt: berth.createdAt,
      updatedAt: berth.updatedAt,
    });
  })
);

// PATCH /api/berths/:id (Port Ops only)
router.patch(
  '/:id',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = updateBerthSchema.parse(req.body);

    const berth = await Berth.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!berth) {
      throw new AppError(404, 'Berth not found', 'NOT_FOUND');
    }

    res.json({
      id: berth._id.toString(),
      code: berth.code,
      name: berth.name,
      length: berth.length,
      maxDraft: berth.maxDraft,
      craneProfile: berth.craneProfile,
      coordinates: berth.coordinates,
      status: berth.status,
      createdAt: berth.createdAt,
      updatedAt: berth.updatedAt,
    });
  })
);

// PATCH /api/berths/:id/status (Port Ops only)
router.patch(
  '/:id/status',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { status } = z.object({ status: z.enum(['FREE', 'OCCUPIED', 'MAINTENANCE']) }).parse(req.body);

    const berth = await Berth.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { new: true, runValidators: true }
    );

    if (!berth) {
      throw new AppError(404, 'Berth not found', 'NOT_FOUND');
    }

    res.json({
      id: berth._id.toString(),
      code: berth.code,
      status: berth.status,
    });
  })
);

// DELETE /api/berths/:id (Port Ops only)
router.delete(
  '/:id',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    // Check if berth has active calls
    const activeCalls = await VesselCall.countDocuments({
      assignedBerthId: req.params.id,
      status: { $in: ['CONFIRMED', 'BERTHED'] },
    });

    if (activeCalls > 0) {
      throw new AppError(409, 'Cannot delete berth with active vessel calls', 'BERTH_IN_USE');
    }

    const berth = await Berth.findByIdAndDelete(req.params.id);
    if (!berth) {
      throw new AppError(404, 'Berth not found', 'NOT_FOUND');
    }
    res.json({ message: 'Berth deleted' });
  })
);

export default router;