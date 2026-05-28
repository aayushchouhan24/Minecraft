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
  let token = '';
  const authHeader = req.headers.authorization;
  
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (req.query.token && typeof req.query.token === 'string') {
    token = req.query.token;
  }

  if (!token) {
    res.status(401).json({ success: false, error: 'Authorization token missing' });
    return;
  }
  
  try {
    const publicKey = loadPublicKey();
    const payload = verifyJWT(token, publicKey);
    
    // Normalize payload: Auth system might use 'userId' instead of 'sub'
    if ((payload as any).userId && !payload.sub) {
      payload.sub = (payload as any).userId;
    }
    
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
