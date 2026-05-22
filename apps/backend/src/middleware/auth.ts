import type { Request, Response, NextFunction } from 'express';
import { verifyJWT, loadPublicKey } from '@sherycraft/auth-utils';
import type { JWTPayload } from '@sherycraft/shared-types';

// ============================================================
// Auth Middleware
// ============================================================

export interface AuthRequest extends Request {
  user?: JWTPayload;
}

/** Requires a valid Bearer JWT. Attaches decoded payload to req.user. */
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Authorization header missing or malformed' });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const publicKey = loadPublicKey();
    const payload = verifyJWT(token, publicKey);
    req.user = payload;
    next();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid token';
    res.status(401).json({ success: false, error: message });
  }
}

/** Requires role === 'admin'. Must be used AFTER requireAuth. */
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Not authenticated' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ success: false, error: 'Admin access required' });
    return;
  }
  next();
}
