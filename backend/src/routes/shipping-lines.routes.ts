import { Router } from 'express';
import { z } from 'zod';
import { ShippingLine, Vessel, User } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize, requireShippingLineAccess } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole } from '@port-management/shared';
import { escapeRegex, queryString, parsePage, parseLimit } from '../middleware/sanitize.js';

const router = Router();

const createShippingLineSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(10).regex(/^[A-Z0-9]+$/),
  contactEmail: z.string().email(),
  preferredBerthIds: z.array(z.string()).optional(),
});

const updateShippingLineSchema = createShippingLineSchema.partial();

// All routes require authentication
router.use(authenticate);

// GET /api/shipping-lines - List all (Port Ops) or own (Agent)
router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const pageNum = parsePage(req.query.page);
    const limitNum = parseLimit(req.query.limit);
    const search = queryString(req.query.search);

    const filter: Record<string, unknown> = {};
    if (req.user!.role === UserRole.SHIPPING_AGENT) {
      filter._id = req.user!.shippingLineId;
    }
    if (search) {
      const term = escapeRegex(search);
      filter.$or = [
        { name: { $regex: term, $options: 'i' } },
        { code: { $regex: term, $options: 'i' } },
      ];
    }

    const [data, total] = await Promise.all([
      ShippingLine.find(filter)
        .populate('preferredBerthIds', 'code name')
        .sort({ name: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      ShippingLine.countDocuments(filter),
    ]);

    res.json({
      data: data.map((sl) => ({
        id: sl._id.toString(),
        name: sl.name,
        code: sl.code,
        contactEmail: sl.contactEmail,
        preferredBerthIds: (sl.preferredBerthIds as any[]).map((b) => ({
          id: b._id.toString(),
          code: b.code,
          name: b.name,
        })),
        createdAt: sl.createdAt,
        updatedAt: sl.updatedAt,
      })),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  })
);

// GET /api/shipping-lines/:id
router.get(
  '/:id',
  requireShippingLineAccess,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const shippingLine = await ShippingLine.findById(req.params.id)
      .populate('preferredBerthIds', 'code name length maxDraft')
      .lean();

    if (!shippingLine) {
      throw new AppError(404, 'Shipping line not found', 'NOT_FOUND');
    }

    res.json({
      id: shippingLine._id.toString(),
      name: shippingLine.name,
      code: shippingLine.code,
      contactEmail: shippingLine.contactEmail,
      preferredBerthIds: (shippingLine.preferredBerthIds as any[]).map((b) => ({
        id: b._id.toString(),
        code: b.code,
        name: b.name,
        length: b.length,
        maxDraft: b.maxDraft,
      })),
      createdAt: shippingLine.createdAt,
      updatedAt: shippingLine.updatedAt,
    });
  })
);

// POST /api/shipping-lines (Port Ops only)
router.post(
  '/',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = createShippingLineSchema.parse(req.body);

    const existing = await ShippingLine.findOne({ code: data.code.toUpperCase() });
    if (existing) {
      throw new AppError(409, 'Shipping line code already exists', 'CODE_EXISTS');
    }

    const shippingLine = await ShippingLine.create({
      ...data,
      code: data.code.toUpperCase(),
      preferredBerthIds: data.preferredBerthIds || [],
    });

    res.status(201).json({
      id: shippingLine._id.toString(),
      name: shippingLine.name,
      code: shippingLine.code,
      contactEmail: shippingLine.contactEmail,
      preferredBerthIds: shippingLine.preferredBerthIds,
      createdAt: shippingLine.createdAt,
      updatedAt: shippingLine.updatedAt,
    });
  })
);

// PATCH /api/shipping-lines/:id
router.patch(
  '/:id',
  requireShippingLineAccess,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = updateShippingLineSchema.parse(req.body);

    if (data.code) {
      const existing = await ShippingLine.findOne({
        code: data.code.toUpperCase(),
        _id: { $ne: req.params.id },
      });
      if (existing) {
        throw new AppError(409, 'Shipping line code already exists', 'CODE_EXISTS');
      }
      data.code = data.code.toUpperCase();
    }

    const shippingLine = await ShippingLine.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { new: true, runValidators: true }
    ).populate('preferredBerthIds', 'code name');

    if (!shippingLine) {
      throw new AppError(404, 'Shipping line not found', 'NOT_FOUND');
    }

    res.json({
      id: shippingLine._id.toString(),
      name: shippingLine.name,
      code: shippingLine.code,
      contactEmail: shippingLine.contactEmail,
      preferredBerthIds: (shippingLine.preferredBerthIds as any[]).map((b) => ({
        id: b._id.toString(),
        code: b.code,
        name: b.name,
      })),
      createdAt: shippingLine.createdAt,
      updatedAt: shippingLine.updatedAt,
    });
  })
);

// DELETE /api/shipping-lines/:id (Port Ops only)
router.delete(
  '/:id',
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const [vessels, users] = await Promise.all([
      Vessel.countDocuments({ operatorId: id }),
      User.countDocuments({ shippingLineId: id }),
    ]);
    if (vessels > 0 || users > 0) {
      throw new AppError(409, 'Cannot delete a shipping line that still has vessels or users', 'SHIPPING_LINE_IN_USE');
    }

    const shippingLine = await ShippingLine.findByIdAndDelete(id);
    if (!shippingLine) {
      throw new AppError(404, 'Shipping line not found', 'NOT_FOUND');
    }
    res.json({ message: 'Shipping line deleted' });
  })
);

export default router;