import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import {
  claimFirstRunPassword,
  clearFailedAttempts,
  createSession,
  extractBearerToken,
  getAuthStatus,
  isRateLimited,
  recordFailedAttempt,
  requireAdmin,
  revokeSession,
  verifyAdminPassword,
} from './server/auth.ts';
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  listCategories,
  listProducts,
  reorderCategories,
  updateCategory,
  updateProduct,
} from './server/db.ts';
import {
  describeDbError,
  ensurePostgresReady,
  isPostgresEnabled,
  pgGetMediaFile,
  pgSaveMediaFile,
} from './server/postgres.ts';
import type { ProductVisibility } from './src/types/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB local disk
const MAX_PG_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB when stored in Postgres
const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeMediaUrl(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return (
      raw.startsWith('/uploads/') ||
      raw.startsWith('/src/assets/') ||
      raw.startsWith('/assets/')
    );
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeOptionalMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isSafeMediaUrl(trimmed) ? trimmed.slice(0, 1000) : null;
}

function sanitizeMediaArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const clean: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && isSafeMediaUrl(trimmed)) {
        clean.push(trimmed.slice(0, 1000));
      }
    }
    if (clean.length >= 20) break;
  }
  return clean;
}

function sanitizePrice(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 1000000) return null;
  return Math.round(num * 100) / 100;
}

function sanitizeVisibility(value: unknown): ProductVisibility {
  return value === 'private' ? 'private' : 'public';
}

interface DetectedMedia {
  ext: string;
  kind: 'image' | 'video';
}

function detectMediaByMagicBytes(buf: Buffer, mimeHeader: string): DetectedMedia | null {
  const mime = mimeHeader.split(';')[0].trim().toLowerCase();

  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', kind: 'image' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', kind: 'image' };
  }
  // GIF: GIF87a or GIF89a
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { ext: '.gif', kind: 'image' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', kind: 'image' };
  }
  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: '.webm', kind: 'video' };
  }
  // MP4 / MOV ISO BMFF: bytes 4..8 === 'ftyp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const ext = mime === 'video/quicktime' ? '.mov' : '.mp4';
    return { ext, kind: 'video' };
  }

  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  await fs.mkdir(UPLOADS_DIR, { recursive: true });

  // Serve uploaded media from Supabase PostgreSQL when configured, otherwise local disk
  app.get('/uploads/:filename', async (req: Request, res: Response, next) => {
    if (!isPostgresEnabled()) {
      next();
      return;
    }
    const filename = req.params.filename;
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).end();
      return;
    }
    try {
      const media = await pgGetMediaFile(filename);
      if (!media) {
        next();
        return;
      }
      res.setHeader('Content-Type', media.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.send(media.data);
    } catch (err) {
      console.error('Media serve error:', err);
      res.status(500).end();
    }
  });

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR, { maxAge: '7d', index: false })
  );

  // Raw binary media upload route MUST be registered before express.json()
  // Parse any Content-Type so empty/nonstandard browser MIME labels still reach magic-byte validation
  app.post(
    '/api/admin/upload',
    requireAdmin,
    express.raw({
      type: () => true,
      limit: MAX_VIDEO_BYTES,
    }),
    async (req: Request, res: Response) => {
      try {
        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          res.status(400).json({ error: 'Please select a valid image or video file.' });
          return;
        }

        const contentType = String(req.headers['content-type'] || '');
        const detected = detectMediaByMagicBytes(buffer, contentType);
        if (!detected) {
          res.status(400).json({
            error:
              'Unsupported file format. Upload JPG, PNG, WebP, GIF images or MP4, WebM, MOV videos.',
          });
          return;
        }

        const usingPg = isPostgresEnabled();
        if (detected.kind === 'image' && buffer.length > MAX_IMAGE_BYTES) {
          res.status(413).json({ error: 'Image size must be 10 MB or less.' });
          return;
        }
        const videoLimit = usingPg ? MAX_PG_VIDEO_BYTES : MAX_VIDEO_BYTES;
        if (detected.kind === 'video' && buffer.length > videoLimit) {
          res.status(413).json({
            error: usingPg
              ? 'Video size must be 25 MB or less (or paste a video URL).'
              : 'Video size must be 60 MB or less.',
          });
          return;
        }

        const filename = `${Date.now()}-${crypto.randomUUID()}${detected.ext}`;
        const canonicalMime = EXT_TO_MIME[detected.ext] || 'application/octet-stream';

        if (usingPg) {
          await pgSaveMediaFile(filename, canonicalMime, buffer);
        } else {
          const resolvedPath = path.resolve(UPLOADS_DIR, filename);
          if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid upload destination.' });
            return;
          }
          await fs.mkdir(UPLOADS_DIR, { recursive: true });
          await fs.writeFile(resolvedPath, buffer);
        }

        res.status(201).json({
          url: `/uploads/${filename}`,
          kind: detected.kind,
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: describeDbError(err, 'Could not save uploaded file.') });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // --- PUBLIC STOREFRONT API ---
  app.get('/api/storefront', async (_req: Request, res: Response) => {
    try {
      const [categories, products] = await Promise.all([
        listCategories(),
        listProducts({ includePrivate: false }),
      ]);
      res.json({ categories, products });
    } catch (err) {
      console.error('Storefront load error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not load storefront products.') });
    }
  });

  // --- ADMIN AUTH API ---
  app.get('/api/admin/status', async (req: Request, res: Response) => {
    try {
      const status = await getAuthStatus(req);
      res.json(status);
    } catch (err) {
      console.error('Auth status error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not check admin status.') });
    }
  });

  app.post('/api/admin/setup', async (req: Request, res: Response) => {
    try {
      const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }

      const result = await claimFirstRunPassword(password);
      if (!result.ok) {
        res.status(409).json({ error: result.reason || 'Setup already completed.' });
        return;
      }

      const token = createSession();
      res.status(201).json({ token, authenticated: true });
    } catch (err) {
      console.error('Admin setup error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not initialize admin password.') });
    }
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    try {
      if (isRateLimited(req)) {
        res.status(429).json({ error: 'Too many failed attempts. Please wait a few minutes.' });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password) {
        res.status(400).json({ error: 'Password is required.' });
        return;
      }

      const status = await getAuthStatus(req);
      if (status.setupRequired) {
        res.status(409).json({
          error: 'No admin password is set yet. Create one using first-time setup.',
          setupRequired: true,
        });
        return;
      }

      const valid = await verifyAdminPassword(password);
      if (!valid) {
        recordFailedAttempt(req);
        res.status(401).json({ error: 'Incorrect password.' });
        return;
      }

      clearFailedAttempts(req);
      const token = createSession();
      res.json({ token, authenticated: true });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not sign in right now.') });
    }
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    revokeSession(extractBearerToken(req));
    res.json({ ok: true });
  });

  // --- PROTECTED ADMIN CATEGORY API ---
  app.get('/api/admin/categories', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const categories = await listCategories();
      res.json({ categories });
    } catch (err) {
      console.error('Admin list categories error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not load categories.') });
    }
  });

  app.post('/api/admin/categories', requireAdmin, async (req: Request, res: Response) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const category = await createCategory(name);
      res.status(201).json({ category });
    } catch (err) {
      console.error('Create category error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not create category.') });
    }
  });

  app.patch('/api/admin/categories/reorder', requireAdmin, async (req: Request, res: Response) => {
    try {
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
        : null;
      if (!orderedIds || orderedIds.length === 0) {
        res.status(400).json({ error: 'Invalid category order.' });
        return;
      }
      const categories = await reorderCategories(orderedIds);
      res.json({ categories });
    } catch (err) {
      console.error('Reorder categories error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not reorder categories.') });
    }
  });

  app.patch('/api/admin/categories/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const name = sanitizeText(req.body?.name, 80);
      if (!id || !name) {
        res.status(400).json({ error: 'Valid category ID and name are required.' });
        return;
      }
      const category = await updateCategory(id, name);
      if (!category) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json({ category });
    } catch (err) {
      console.error('Update category error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not update category.') });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      if (!id) {
        res.status(400).json({ error: 'Invalid category ID.' });
        return;
      }
      const deleted = await deleteCategory(id);
      if (!deleted) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete category error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not delete category.') });
    }
  });

  // --- PROTECTED ADMIN PRODUCT API ---
  app.get('/api/admin/products', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const products = await listProducts({ includePrivate: true });
      res.json({ products });
    } catch (err) {
      console.error('Admin list products error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not load products.') });
    }
  });

  app.post('/api/admin/products', requireAdmin, async (req: Request, res: Response) => {
    try {
      const name = sanitizeText(req.body?.name, 140);
      if (!name) {
        res.status(400).json({ error: 'Product name is required.' });
        return;
      }
      const price = sanitizePrice(req.body?.price);
      if (price === null) {
        res.status(400).json({ error: 'Please enter a valid price.' });
        return;
      }
      const coverImage = sanitizeOptionalMediaUrl(req.body?.coverImage) ?? '';
      if (!coverImage) {
        res.status(400).json({ error: 'Please add a valid cover image.' });
        return;
      }

      const product = await createProduct({
        name,
        description: sanitizeText(req.body?.description, 4000),
        price,
        coverImage,
        galleryImages: sanitizeMediaArray(req.body?.galleryImages),
        videoUrl: sanitizeOptionalMediaUrl(req.body?.videoUrl),
        categoryId:
          typeof req.body?.categoryId === 'string' && req.body.categoryId.trim()
            ? req.body.categoryId.trim()
            : null,
        visibility: sanitizeVisibility(req.body?.visibility),
      });
      res.status(201).json({ product });
    } catch (err) {
      console.error('Create product error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not create product.') });
    }
  });

  app.patch('/api/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      if (!id) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }

      const patch: Parameters<typeof updateProduct>[1] = {};
      if (req.body?.name !== undefined) {
        const name = sanitizeText(req.body.name, 140);
        if (!name) {
          res.status(400).json({ error: 'Product name cannot be empty.' });
          return;
        }
        patch.name = name;
      }
      if (req.body?.description !== undefined) {
        patch.description = sanitizeText(req.body.description, 4000);
      }
      if (req.body?.price !== undefined) {
        const price = sanitizePrice(req.body.price);
        if (price === null) {
          res.status(400).json({ error: 'Please enter a valid price.' });
          return;
        }
        patch.price = price;
      }
      if (req.body?.coverImage !== undefined) {
        const cover = sanitizeOptionalMediaUrl(req.body.coverImage);
        if (!cover) {
          res.status(400).json({ error: 'Please add a valid cover image.' });
          return;
        }
        patch.coverImage = cover;
      }
      if (req.body?.galleryImages !== undefined) {
        patch.galleryImages = sanitizeMediaArray(req.body.galleryImages);
      }
      if (req.body?.videoUrl !== undefined) {
        patch.videoUrl = sanitizeOptionalMediaUrl(req.body.videoUrl);
      }
      if (req.body?.categoryId !== undefined) {
        patch.categoryId =
          typeof req.body.categoryId === 'string' && req.body.categoryId.trim()
            ? req.body.categoryId.trim()
            : null;
      }
      if (req.body?.visibility !== undefined) {
        patch.visibility = sanitizeVisibility(req.body.visibility);
      }

      const product = await updateProduct(id, patch);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ product });
    } catch (err) {
      console.error('Update product error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not update product.') });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      if (!id) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const deleted = await deleteProduct(id);
      if (!deleted) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete product error:', err);
      res.status(500).json({ error: describeDbError(err, 'Could not delete product.') });
    }
  });

  // Return clean JSON errors for body-parser failures (e.g., payload too large, invalid JSON)
  app.use(
    '/api',
    (
      err: unknown,
      _req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (!err || typeof err !== 'object') {
        next(err);
        return;
      }
      const errorObj = err as { type?: string; status?: number };
      if (errorObj.type === 'entity.too.large' || errorObj.status === 413) {
        res.status(413).json({
          error: 'File is too large. Images must be 10 MB or less and videos 25–60 MB max.',
        });
        return;
      }
      if (errorObj.type === 'entity.parse.failed' || errorObj.status === 400) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }
      next(err);
    }
  );

  // Never serve SPA HTML for unknown API or upload endpoints
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (IS_PRODUCTION) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Keno Store server running on http://0.0.0.0:${PORT}`);
    if (isPostgresEnabled()) {
      ensurePostgresReady()
        .then(() => {
          console.log('Supabase PostgreSQL schema ready.');
        })
        .catch((err) => {
          console.error(
            'Supabase schema auto-setup deferred until next request:',
            err instanceof Error ? err.message : String(err)
          );
        });
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
