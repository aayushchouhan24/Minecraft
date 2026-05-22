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
      throw createError('Pack not found', 404);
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

    const serverHashes = pack.manifest.hashes as Record<string, string>;
    const toDownload: string[] = [];
    const toDelete: string[] = [];

    // Files that need downloading (missing or hash mismatch)
    for (const [filePath, serverHash] of Object.entries(serverHashes)) {
      if (clientHashes[filePath] !== serverHash) {
        toDownload.push(filePath);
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
      if (!zipFile) {
        throw createError('Modpack zip file is required', 400);
      }

      // Upload zip to Pixxo
      const uploadResult = await uploadModpackZip(zipFile.buffer, body.id, body.version);

      // Compute hash of zip
      const zipHash = computeSHA256(zipFile.buffer);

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
          hashes: { ...body.hashes, 'pack.zip': zipHash },
        },
        pixxoFileId: uploadResult.fileId,
        downloadUrl: uploadResult.url,
        featured: false,
        playerCount: 0,
      });

      res.status(201).json({ success: true, data: pack });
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
