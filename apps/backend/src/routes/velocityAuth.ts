import { Router, type Response, type Request } from 'express';
import { verifyJWT, loadPrivateKey } from '@sherycraft/auth-utils';
import { UserModel } from '../db/models/User.model.js';
import { SessionModel } from '../db/models/Session.model.js';
import { ServerModel } from '../db/models/Server.model.js';
import { createError } from '../middleware/errorHandler.js';

const router = Router();

// ============================================================
// Internal Velocity Auth Verification
// POST /api/internal/velocity/verify
// ============================================================

router.post('/verify', async (req: Request, res: Response, next) => {
  try {
    // 1. Check internal API key
    const apiKey = req.headers['x-internal-api-key'];
    if (apiKey !== (process.env.INTERNAL_API_KEY || 'sherycraft_internal_dev_key')) {
      throw createError('Unauthorized: Invalid Internal API Key', 401);
    }

    // 2. Extract Token and Optional Server ID
    const { token: rawToken } = req.body;
    if (!rawToken) {
      throw createError('Missing token in request body', 400);
    }

    const [jwtToken, serverId] = rawToken.split(':::');

    // 3. Verify JWT
    const privateKey = loadPrivateKey();
    const decoded = verifyJWT(jwtToken, privateKey) as any;

    if (!decoded || !decoded.userId || !decoded.sessionId) {
      return res.json({ valid: false, reason: 'Invalid or malformed token' });
    }

    // 4. Verify Session exists and isn't revoked
    const session = await SessionModel.findOne({ sessionId: decoded.sessionId, revoked: false });
    if (!session || session.expiresAt < new Date()) {
      return res.json({ valid: false, reason: 'Session expired or revoked' });
    }

    // 5. Verify User
    const user = await UserModel.findById(decoded.userId);
    if (!user || user.banned) {
      return res.json({ valid: false, reason: 'User not found or banned' });
    }

    // 6. Look up target server if provided
    let targetIp = null;
    let targetPort = null;
    let targetName = null;

    if (serverId) {
      const server = await ServerModel.findById(serverId);
      if (server) {
        targetIp = server.ip;
        targetPort = server.port;
        targetName = server.name;
      }
    }

    // Return success to Velocity
    return res.json({
      valid: true,
      userId: user._id.toString(),
      username: user.username,
      role: user.role,
      targetIp,
      targetPort,
      targetName
    });

  } catch (err) {
    if ((err as Error).message === 'jwt expired') {
      return res.json({ valid: false, reason: 'Token expired' });
    }
    // Return false for any other JWT verification errors
    if ((err as Error).name === 'JsonWebTokenError') {
      return res.json({ valid: false, reason: 'Invalid token signature' });
    }
    next(err);
  }
});

export default router;
