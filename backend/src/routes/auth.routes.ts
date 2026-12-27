import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User, ShippingLine } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole } from '@port-management/shared';

const router = Router();

// NOTE: `role` is deliberately NOT accepted from the client. Public self-registration
// always creates a SHIPPING_AGENT; allowing the caller to pick their own role let
// anyone mint a PORT_OPS (full admin) account. PORT_OPS users are provisioned by the
// seed script or by an existing PORT_OPS user.
const registerSchema = z.object({
  // trim/lowercase must run *before* .email(): Zod applies these in order, so
  // validating first would reject "  A@B.com " outright instead of cleaning it.
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
  role: z.literal('SHIPPING_AGENT').optional(),
  shippingLineName: z.string().min(2).max(100).optional(),
  shippingLineCode: z.string().min(2).max(10).optional(),
  shippingLineContactEmail: z.string().email().optional(),
});

const loginSchema = z.object({
  // Order matters — see registerSchema above.
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

// Helper to generate tokens
const generateTokens = (user: any) => {
  const payload = {
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    shippingLineId: user.shippingLineId?.toString(),
  };

  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as any,
  });

  const refreshToken = jwt.sign(
    { userId: user._id.toString() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRY as any }
  );

  return { accessToken, refreshToken };
};

// Helper to set refresh token cookie
const setRefreshTokenCookie = (res: Response, refreshToken: string): void => {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

// POST /api/auth/register
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);

    // Self-registration is always a shipping agent, regardless of what the client sent.
    const role = UserRole.SHIPPING_AGENT;

    // Check if email already exists
    const existingUser = await User.findOne({ email: data.email });
    if (existingUser) {
      throw new AppError(409, 'Email already registered', 'EMAIL_EXISTS');
    }

    // Validate shipping line data
    if (!data.shippingLineName || !data.shippingLineCode || !data.shippingLineContactEmail) {
      throw new AppError(400, 'Shipping line details required for agent registration', 'MISSING_SHIPPING_LINE');
    }

    // Check if shipping line code exists
    const existingLine = await ShippingLine.findOne({ code: data.shippingLineCode.toUpperCase() });
    if (existingLine) {
      throw new AppError(409, 'Shipping line code already exists', 'SHIPPING_LINE_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);

    // Create shipping line, then the user that owns it. If the user insert fails
    // (e.g. two requests racing on the same email, which the findOne above cannot
    // prevent) the shipping line is removed so it is not left behind orphaned and
    // blocking its code.
    const shippingLine = await ShippingLine.create({
      name: data.shippingLineName,
      code: data.shippingLineCode.toUpperCase(),
      contactEmail: data.shippingLineContactEmail,
      preferredBerthIds: [],
    });

    const shippingLineId: string = shippingLine._id.toString();

    let user;
    try {
      user = await User.create({
        email: data.email,
        passwordHash,
        role,
        shippingLineId,
      });
    } catch (error) {
      await ShippingLine.deleteOne({ _id: shippingLine._id });
      throw error;
    }

    const { accessToken, refreshToken } = generateTokens(user);
    setRefreshTokenCookie(res, refreshToken);

    res.status(201).json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        shippingLineId: user.shippingLineId?.toString(),
      },
      accessToken,
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);

    const user = await User.findOne({ email: data.email }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(data.password, user.passwordHash);
    if (!isValid) {
      throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    const { accessToken, refreshToken } = generateTokens(user);
    setRefreshTokenCookie(res, refreshToken);

    res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        shippingLineId: user.shippingLineId?.toString(),
      },
      accessToken,
    });
  })
);

// POST /api/auth/refresh
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) {
      throw new AppError(401, 'Refresh token required', 'REFRESH_TOKEN_MISSING');
    }

    let decoded: { userId: string };
    try {
      decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { userId: string };
    } catch {
      throw new AppError(401, 'Invalid refresh token', 'REFRESH_TOKEN_INVALID');
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      throw new AppError(401, 'User not found', 'USER_NOT_FOUND');
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);
    setRefreshTokenCookie(res, newRefreshToken);

    res.json({ accessToken });
  })
);

// POST /api/auth/logout
router.post(
  '/logout',
  (_req, res) => {
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
    });
    res.json({ message: 'Logged out successfully' });
  }
);

// GET /api/auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        shippingLineId: user.shippingLineId?.toString(),
      },
    });
  })
);

// GET /api/auth/users (Port Ops only - list all users)
router.get(
  '/users',
  authenticate,
  authorize(UserRole.PORT_OPS),
  asyncHandler(async (_req, res) => {
    const users = await User.find().select('-passwordHash').populate('shippingLineId', 'name code');
    res.json({
      data: users.map((u) => ({
        id: u._id.toString(),
        email: u.email,
        role: u.role,
        shippingLine: u.shippingLineId
          ? { id: (u.shippingLineId as any)._id.toString(), name: (u.shippingLineId as any).name, code: (u.shippingLineId as any).code }
          : null,
        createdAt: u.createdAt,
      })),
    });
  })
);

export default router;