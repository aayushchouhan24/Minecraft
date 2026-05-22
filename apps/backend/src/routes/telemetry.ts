import { Router, type Response } from 'express';
import type { TelemetryMetrics } from '@sherycraft/shared-types';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import { pushMetrics, getMetricsHistory } from '../services/redis.js';
import { emitTelemetry } from '../services/socket.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Telemetry Routes
// POST /api/telemetry/:serverId/push  — [internal] push metrics from game server
// GET  /api/telemetry/:serverId/history — get historical metrics
// ============================================================

const router = Router();

// Internal secret for server→API telemetry pushes
const TELEMETRY_SECRET = process.env.TELEMETRY_SECRET ?? 'change-me-telemetry-secret';

// ------ Push Metrics (called by the Minecraft server plugin) ------

router.post('/:serverId/push', async (req, res: Response, next) => {
  try {
    const secret = req.headers['x-telemetry-secret'];
    if (secret !== TELEMETRY_SECRET) {
      throw createError('Unauthorized telemetry push', 401);
    }

    const metrics: TelemetryMetrics = {
      serverId: req.params.serverId,
      tps: req.body.tps ?? 20.0,
      ramUsedGb: req.body.ramUsedGb ?? 0,
      ramTotalGb: req.body.ramTotalGb ?? 0,
      cpuPercent: req.body.cpuPercent ?? 0,
      networkInKbps: req.body.networkInKbps ?? 0,
      networkOutKbps: req.body.networkOutKbps ?? 0,
      playerCount: req.body.playerCount ?? 0,
      timestamp: new Date().toISOString(),
    };

    // Store in Redis ring buffer + broadcast to Socket.IO subscribers
    await pushMetrics(req.params.serverId, metrics);
    emitTelemetry(req.params.serverId, metrics);

    res.json({ success: true, data: { message: 'Metrics received' } });
  } catch (err) {
    next(err);
  }
});

// ------ Get Metrics History ------

router.get('/:serverId/history', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const count = Math.min(parseInt(req.query.count as string ?? '60', 10), 100);
    const history = await getMetricsHistory(req.params.serverId, count);
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

export default router;
