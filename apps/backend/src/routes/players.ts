import { Router, type Response } from 'express';
import { UserModel } from '../db/models/User.model.js';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Player Management Routes
// GET  /api/players          — [admin] list all players
// POST /api/players/:id/ban   — [admin] ban a player
// POST /api/players/:id/unban — [admin] unban a player
// POST /api/players/:id/role  — [admin] set role (player | admin)
// ============================================================

const router = Router();

router.get('/', requireAuth, requireAdmin, async (_req, res: Response, next) => {
  try {
    const users = await UserModel.find().sort({ createdAt: -1 }).select('-passwordHash');
    res.json({ success: true, data: users });
  } catch (err) { next(err); }
});

router.post('/:id/ban', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const { reason } = req.body as { reason?: string };
    const updated = await UserModel.findByIdAndUpdate(
      req.params.id,
      { banned: true, banReason: reason ?? 'Violating server rules' },
      { new: true }
    );
    if (!updated) {throw createError('User not found', 404);}
    res.json({ success: true, data: { message: `${updated.username} banned` } });
  } catch (err) { next(err); }
});

router.post('/:id/unban', requireAuth, requireAdmin, async (_req, res: Response, next) => {
  try {
    const updated = await UserModel.findByIdAndUpdate(
      _req.params.id,
      { banned: false, banReason: null },
      { new: true }
    );
    if (!updated) {throw createError('User not found', 404);}
    res.json({ success: true, data: { message: `${updated.username} unbanned` } });
  } catch (err) { next(err); }
});

router.post('/:id/role', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const { role } = req.body as { role?: string };
    if (!role || !['player', 'admin'].includes(role)) {
      throw createError('Invalid role. Must be player or admin', 400);
    }
    const updated = await UserModel.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    );
    if (!updated) {throw createError('User not found', 404);}
    res.json({ success: true, data: { message: `${updated.username} is now ${role}` } });
  } catch (err) { next(err); }
});

export default router;
