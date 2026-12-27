import { Types } from 'mongoose';
import { Router, Response } from 'express';
import { z } from 'zod';
import { Vessel, ShippingLine, VesselCall } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize, requireShippingLineAccess } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole, VesselType, VesselCallStatus } from '@port-management/shared';
import { escapeRegex, queryString, parsePage, parseLimit } from '../middleware/sanitize.js';

const router = Router();

const createVesselSchema = z.object({
  imo: z.string().regex(/^\d{7}$/, 'IMO must be 7 digits'),
  name: z.string().min(2).max(100),
  loa: z.number().min(1).max(500),
  beam: z.number().min(1).max(100),
  draft: z.number().min(0.1).max(30),
  type: z.enum([
    'CONTAINER',
    'BULK_CARRIER',
    'TANKER',
    'RO_RO',
    'GENERAL_CARGO',
    'CRUISE',
    'OTHER',
  ]),
  operatorId: z.string().optional(), // Port Ops can specify, agents get their own
});

const updateVesselSchema = createVesselSchema.partial().omit({ imo: true });

// All routes require authentication
router.use(authenticate);

// GET /api/vessels - List vessels
router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const pageNum = parsePage(req.query.page);
    const limitNum = parseLimit(req.query.limit);

    const search = queryString(req.query.search);
    const type = queryString(req.query.type);
    const operatorId = queryString(req.query.operatorId);

    const filter: Record<string, unknown> = {};

    // Role-based filtering
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      filter.operatorId = req.user!.shippingLineId;
    } else if (operatorId) {
      filter.operatorId = operatorId;
    }

    if (search) {
      const term = escapeRegex(search);
      filter.$or = [
        { name: { $regex: term, $options: 'i' } },
        { imo: { $regex: term, $options: 'i' } },
      ];
    }
    if (type) {
      filter.type = type;
    }

    const [data, total] = await Promise.all([
      Vessel.find(filter)
        .populate('operatorId', 'name code')
        .sort({ name: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Vessel.countDocuments(filter),
    ]);

    res.json({
      // `operatorId` is null-safe here: a vessel whose shipping line was deleted
      // leaves a dangling reference that populate() resolves to null, which
      // previously threw and turned the whole list into a 500.
      data: data.map((v) => {
        const op = v.operatorId as any;
        return {
          id: v._id.toString(),
          imo: v.imo,
          name: v.name,
          loa: v.loa,
          beam: v.beam,
          draft: v.draft,
          type: v.type,
          operator: op
            ? {
                id: (op._id ?? op).toString(),
                name: op.name ?? 'Unknown operator',
                code: op.code ?? '—',
              }
            : null,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
        };
      }),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  })
);

// GET /api/vessels/types/list - Get vessel types for dropdowns.
// Must be registered before `/:id`, otherwise Express matches this path as
// `/:id` with id="types" and the request fails with a CastError.
router.get(
  '/types/list',
  (_req, res: Response) => {
    res.json({ data: Object.values(VesselType) });
  }
);

// GET /api/vessels/:id
router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const vessel = await Vessel.findById(req.params.id).populate('operatorId', 'name code').lean();

    if (!vessel) {
      throw new AppError(404, 'Vessel not found', 'NOT_FOUND');
    }

    const op = vessel.operatorId as any;

    // Check access for shipping agents. A vessel with an unresolvable operator
    // is denied rather than allowed: `op._id` would have thrown here, and
    // treating "no operator" as "not mine" is the safe reading.
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      const ownerId = op ? (op._id ?? op).toString() : null;
      if (!ownerId || ownerId !== req.user!.shippingLineId?.toString()) {
        throw new AppError(403, 'Access denied to this vessel', 'FORBIDDEN');
      }
    }

    res.json({
      data: {
        id: vessel._id.toString(),
        imo: vessel.imo,
        name: vessel.name,
        loa: vessel.loa,
        beam: vessel.beam,
        draft: vessel.draft,
        type: vessel.type,
        operator: op
          ? {
              id: (op._id ?? op).toString(),
              name: op.name ?? 'Unknown operator',
              code: op.code ?? '—',
            }
          : null,
        createdAt: vessel.createdAt,
        updatedAt: vessel.updatedAt,
      },
    });
  })
);

// POST /api/vessels
router.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = createVesselSchema.parse(req.body);

    // Determine operatorId based on role
    let operatorId: string;
    if (req.user!.role === UserRole.PORT_OPS) {
      if (!data.operatorId) {
        throw new AppError(400, 'operatorId required for Port Ops', 'MISSING_OPERATOR');
      }
      operatorId = data.operatorId;
    } else {
      operatorId = req.user!.shippingLineId!.toString();
    }

    // Verify shipping line exists
    const shippingLine = await ShippingLine.findById(operatorId);
    if (!shippingLine) {
      throw new AppError(404, 'Shipping line not found', 'SHIPPING_LINE_NOT_FOUND');
    }

    // Check IMO uniqueness
    const existing = await Vessel.findOne({ imo: data.imo });
    if (existing) {
      throw new AppError(409, 'Vessel with this IMO already exists', 'IMO_EXISTS');
    }

    const vessel = await Vessel.create({
      ...data,
      operatorId,
    });

    await vessel.populate('operatorId', 'name code');
    const op = vessel.operatorId as any;

    res.status(201).json({
      id: vessel._id.toString(),
      imo: vessel.imo,
      name: vessel.name,
      loa: vessel.loa,
      beam: vessel.beam,
      draft: vessel.draft,
      type: vessel.type,
      operator: {
        id: op._id?.toString() || op.toString(),
        name: op.name,
        code: op.code,
      },
      createdAt: vessel.createdAt,
      updatedAt: vessel.updatedAt,
    });
  })
);

// PATCH /api/vessels/:id
router.patch(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const vessel = await Vessel.findById(req.params.id);
    if (!vessel) {
      throw new AppError(404, 'Vessel not found', 'NOT_FOUND');
    }

    // Check access
    if (
      req.user!.role === UserRole.SHIPPING_AGENT &&
      vessel.operatorId.toString() !== req.user!.shippingLineId?.toString()
    ) {
      throw new AppError(403, 'Access denied to this vessel', 'FORBIDDEN');
    }

    // `operatorId` is split off so it never reaches Object.assign below: only Port
    // Ops may move a vessel to another shipping line. Assigning it unconditionally
    // let an agent hand their vessel to (or claim one for) any shipping line.
    const { operatorId, ...data } = updateVesselSchema.parse(req.body);

    if (operatorId && req.user!.role === UserRole.PORT_OPS) {
      const shippingLine = await ShippingLine.findById(operatorId);
      if (!shippingLine) {
        throw new AppError(404, 'Shipping line not found', 'SHIPPING_LINE_NOT_FOUND');
      }
      vessel.operatorId = new Types.ObjectId(operatorId);
    }

    Object.assign(vessel, data);
    await vessel.save();
    await vessel.populate('operatorId', 'name code');
    const op = vessel.operatorId as any;

    res.json({
      data: {
        id: vessel._id.toString(),
        imo: vessel.imo,
        name: vessel.name,
        loa: vessel.loa,
        beam: vessel.beam,
        draft: vessel.draft,
        type: vessel.type,
        operator: {
          id: op._id?.toString() || op.toString(),
          name: op.name,
          code: op.code,
        },
        createdAt: vessel.createdAt,
        updatedAt: vessel.updatedAt,
      },
    });
  })
);

// DELETE /api/vessels/:id
router.delete(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const vessel = await Vessel.findById(req.params.id);
    if (!vessel) {
      throw new AppError(404, 'Vessel not found', 'NOT_FOUND');
    }

    // Check access
    if (
      req.user!.role === UserRole.SHIPPING_AGENT &&
      vessel.operatorId.toString() !== req.user!.shippingLineId?.toString()
    ) {
      throw new AppError(403, 'Access denied to this vessel', 'FORBIDDEN');
    }

    const openCalls = await VesselCall.countDocuments({
      vesselId: vessel._id,
      status: { $in: [VesselCallStatus.REQUESTED, VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
    });
    if (openCalls > 0) {
      throw new AppError(409, 'Cannot delete a vessel with open vessel calls', 'VESSEL_IN_USE');
    }

    await vessel.deleteOne();
    res.json({ message: 'Vessel deleted' });
  })
);

export default router;