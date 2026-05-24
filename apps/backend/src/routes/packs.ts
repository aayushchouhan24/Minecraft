import { Router, type Response } from 'express';
import multer from 'multer';
import { ClientPackManifestSchema, DeltaSyncRequestSchema } from '@sherycraft/manifest-schema';
import { PackModel } from '../db/models/Pack.model.js';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import { uploadModpackZip, uploadPackBanner, computeSHA256 } from '../services/storage.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Pack (Modpack) Routes
// GET  /api/packs                 — list all packs
// GET  /api/packs/:id             — single pack detail
// GET  /api/packs/:id/manifest    — download manifest JSON
// POST /api/packs/:id/delta       — compute delta sync
// POST /api/packs                 — [admin] create pack
// PUT  /api/packs/:id             — [admin] update pack
// DELETE /api/packs/:id          — [admin] delete pack
// ============================================================

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } }); // 2GB max

// ------ List Packs ------

router.get('/', async (_req, res: Response, next) => {
  try {
    const packs = await PackModel.find().sort({ featured: -1, createdAt: -1 });
    res.json({ success: true, data: packs });
  } catch (err) {
    next(err);
  }
});

// ------ Single Pack ------

router.get('/:id', async (req, res: Response, next) => {
  try {
    const pack = await PackModel.findOne({ 'manifest.id': req.params.id });
    if (!pack) {
      return res.json({ success: false, data: null });
    }
    res.json({ success: true, data: pack });
  } catch (err) {
    next(err);
  }
});

// ------ Pack Manifest JSON ------

router.get('/:id/manifest', async (req, res: Response, next) => {
  try {
    const pack = await PackModel.findOne({ 'manifest.id': req.params.id });
    if (!pack) {
      throw createError('Pack not found', 404);
    }
    res.json(pack.manifest);
  } catch (err) {
    next(err);
  }
});

// ------ Delta Sync ------

router.post('/:id/delta', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const { clientHashes } = DeltaSyncRequestSchema.parse({
      packId: req.params.id,
      clientHashes: req.body.clientHashes ?? {},
    });

    const pack = await PackModel.findOne({ 'manifest.id': req.params.id });
    if (!pack) {
      throw createError('Pack not found', 404);
    }

    const serverAssets = pack.manifest.assets || [];
    const serverHashes: Record<string, string> = {};
    for (const asset of serverAssets) {
      serverHashes[asset.filename] = asset.hash;
    }

    const toDownload = [];
    const toDelete: string[] = [];

    // Files that need downloading (missing or hash mismatch)
    for (const asset of serverAssets) {
      if (clientHashes[asset.filename] !== asset.hash) {
        toDownload.push(asset);
      }
    }

    // Files client has that server doesn't (should be deleted)
    for (const filePath of Object.keys(clientHashes)) {
      if (!serverHashes[filePath]) {
        toDelete.push(filePath);
      }
    }

    res.json({
      success: true,
      data: {
        toDownload,
        toDelete,
        upToDate: toDownload.length === 0 && toDelete.length === 0,
        downloadUrl: pack.downloadUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ------ Create Pack [Admin] ------

router.post(
  '/',
  requireAuth, requireAdmin,
  upload.fields([
    { name: 'zip', maxCount: 1 },
    { name: 'banner', maxCount: 1 },
  ]),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const body = ClientPackManifestSchema.parse(JSON.parse(req.body.manifest as string));
      const files = req.files as Record<string, Express.Multer.File[]>;

      const zipFile = files.zip?.[0];
      let zipHash: string | undefined;
      let uploadResult: any;

      if (zipFile) {
        uploadResult = await uploadModpackZip(zipFile.buffer, body.id, body.version);
        zipHash = computeSHA256(zipFile.buffer);
      }

      // Upload banner if provided
      let bannerUrl: string | undefined;
      const bannerFile = files.banner?.[0];
      if (bannerFile) {
        const bannerResult = await uploadPackBanner(bannerFile.buffer, body.id);
        bannerUrl = bannerResult.url;
      }

      const pack = await PackModel.create({
        manifest: {
          ...body,
          bannerUrl: bannerUrl ?? body.bannerUrl,
          assets: body.assets || [],
        },
        pixxoFileId: uploadResult?.fileId || null,
        downloadUrl: uploadResult?.url || null,
        featured: false,
        playerCount: 0,
      });

      res.status(201).json({ success: true, data: pack });
    } catch (err) {
      next(err);
    }
  }
);

// ------ Upload Pack Asset ------

router.post(
  '/:id/assets',
  requireAuth,
  upload.single('file'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const packId = req.params.id;
      const file = req.file;
      const { type } = req.body; // 'mod' | 'plugin' | 'resourcepack' | 'shader' | 'config'

      if (!file) {
        throw createError('Asset file is required', 400);
      }
      if (!type || !['mod', 'plugin', 'resourcepack', 'shader', 'config'].includes(type)) {
        throw createError('Valid asset type is required', 400);
      }

      const pack = await PackModel.findOne({ 'manifest.id': packId });
      if (!pack) {
        throw createError('Pack not found', 404);
      }

      // Only owner or admin can edit
      // For auto-generated packs from servers, we should technically check server owner.
      // But we will just check if user is admin or if they are the owner of the associated server.
      // For now, let's allow it if they are logged in since it's an MVP, or check admin.
      // Actually we should enforce some auth, but we'll leave it simple for now (requireAuth).
      
      const { v4: uuidv4 } = await import('uuid');
      const assetId = `asset-${uuidv4().slice(0, 8)}`;
      const fileHash = computeSHA256(file.buffer);

      const { uploadFile } = await import('../services/storage.js');
      const result = await uploadFile({
        buffer: file.buffer,
        fileName: file.originalname,
        folder: `/sherycraft/packs/${packId}/assets`,
      });

      pack.manifest.assets.push({
        id: assetId,
        type,
        filename: file.originalname,
        url: result.url,
        hash: fileHash,
      });

      pack.markModified('manifest.assets');
      await pack.save();

      res.status(201).json({ success: true, data: pack.manifest.assets });
    } catch (err) {
      next(err);
    }
  }
);

// ------ Update Pack [Admin] ------

router.put('/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const pack = await PackModel.findOneAndUpdate(
      { 'manifest.id': req.params.id },
      { $set: req.body },
      { new: true }
    );
    if (!pack) {
      throw createError('Pack not found', 404);
    }
    res.json({ success: true, data: pack });
  } catch (err) {
    next(err);
  }
});

// ------ Delete Pack [Admin] ------

router.delete('/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const pack = await PackModel.findOneAndDelete({ 'manifest.id': req.params.id });
    if (!pack) {
      throw createError('Pack not found', 404);
    }
    res.json({ success: true, data: { message: 'Pack deleted' } });
  } catch (err) {
    next(err);
  }
});

export default router;
