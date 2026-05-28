import { Router, type Response, type Request } from 'express';
import { ClientPackModel } from '../db/models/ClientPack.model.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';
import { generateClientManifest, invalidateClientPackCache } from '../services/clientPack.js';
import { uploadToPixxo } from '../services/pixxo.js';
import multer from 'multer';

const upload = multer({ dest: 'uploads/' });

const router = Router();

// ── Upload Direct Client File ─────────────────────────────────
router.post('/upload-direct', requireAuth, upload.single('file'), async (req: AuthRequest, res: Response, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    // Upload to Pixxo inside the 'client-mods' folder
    const pixxoResult = await uploadToPixxo(
      req.file.path,
      req.file.originalname,
      '/client-mods'
    );

    res.json({ success: true, url: pixxoResult.url });
  } catch (err) {
    next(err);
  }
});

// ── List All Client Packs ─────────────────────────────────────
router.get('/', requireAuth, async (_req, res: Response, next) => {
  try {
    const packs = await ClientPackModel.find().sort({ createdAt: -1 });
    res.json({ success: true, data: packs });
  } catch (err) {
    next(err);
  }
});

// ── Get Single Client Pack ────────────────────────────────────
router.get('/:id', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const pack = await ClientPackModel.findById(req.params.id);
    if (!pack) return res.status(404).json({ success: false, error: 'Client pack not found' });
    res.json({ success: true, data: pack });
  } catch (err) {
    next(err);
  }
});

// ── Resolve Client Manifest for a Version ─────────────────────
// Called by the launcher — requires user JWT
router.get('/:id/manifest', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const { version } = req.query;
    if (!version || typeof version !== 'string') {
      return res.status(400).json({ success: false, error: 'version query parameter is required' });
    }
    const manifest = await generateClientManifest([req.params.id], version);
    res.json({ success: true, data: manifest });
  } catch (err: any) {
    next(err);
  }
});

// ── Create Client Pack (Admin only) ───────────────────────────
router.post('/', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    if (req.user!.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    const { name, description, icon, runtime, mods, resourcePacks, shaders } = req.body;
    if (!name || !runtime) {
      return res.status(400).json({ success: false, error: 'name and runtime are required' });
    }
    const pack = await ClientPackModel.create({
      name, description, icon, runtime,
      mods: mods ?? [],
      resourcePacks: resourcePacks ?? [],
      shaders: shaders ?? [],
    });
    res.status(201).json({ success: true, data: pack });
  } catch (err) {
    next(err);
  }
});

// ── Update Client Pack (Admin only) ───────────────────────────
router.put('/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    if (req.user!.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    const pack = await ClientPackModel.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!pack) return res.status(404).json({ success: false, error: 'Client pack not found' });

    // Invalidate all cached manifests for this pack
    await invalidateClientPackCache(req.params.id);

    res.json({ success: true, data: pack });
  } catch (err) {
    next(err);
  }
});

// ── Delete Client Pack (Admin only) ───────────────────────────
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    if (req.user!.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    const pack = await ClientPackModel.findByIdAndDelete(req.params.id);
    if (!pack) return res.status(404).json({ success: false, error: 'Client pack not found' });
    await invalidateClientPackCache(req.params.id);
    res.json({ success: true, message: 'Client pack deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
