import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, IUser } from '../models/index.js';
import { UserRole } from '@port-management/shared';

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  shippingLineId?: string;
}

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const accessToken = req.cookies?.accessToken || req.headers.authorization?.replace('Bearer ', '');

    if (!accessToken) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = jwt.verify(accessToken, env.JWT_ACCESS_SECRET) as JWTPayload;

    const user = await User.findById(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    next();
  };
};

/**
 * Restricts a shipping-line-scoped route to the caller's own shipping line.
 * Port Ops bypass the check.
 *
 * The target id is resolved from `:shippingLineId`, then `:id` (routes such as
 * `/api/shipping-lines/:id` identify the shipping line with the generic `id`
 * param), then the body/query. If no id can be resolved the request is denied
 * rather than allowed through — failing open here previously let any agent read
 * and modify arbitrary shipping lines.
 */
export const requireShippingLineAccess = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  // Port Ops can access all shipping lines
  if (req.user.role === UserRole.PORT_OPS) {
    next();
    return;
  }

  // Shipping Agents can only access their own shipping line
  const target =
    req.params.shippingLineId ||
    req.params.id ||
    req.body?.shippingLineId ||
    req.query.shippingLineId;

  const ownId = req.user.shippingLineId?.toString();

  if (!target || !ownId || ownId !== String(target)) {
    res.status(403).json({ error: 'Access denied to this shipping line' });
    return;
  }

  next();
};