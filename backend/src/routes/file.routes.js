import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireTenant, requireFile } from '../middleware/requireTenant.js';
import { upload } from '../middleware/upload.js';
import { HttpError, asyncHandler } from '../lib/httpError.js';
import { parseUuid } from '../lib/validation.js';
import {
  uploadFile,
  listFiles,
  getFileDetails,
  listVersions,
  downloadFile,
  deleteFile,
  restoreVersion,
} from '../services/fileService.js';
import { createShare } from '../services/shareService.js';

const router = Router();

router.use(requireAuth);

const asQueryMember = requireTenant({ source: 'query', key: 'tenant_id' });
const asBodyMember = requireTenant({ source: 'body', key: 'tenant_id' });

// Reject repeated query parameters such as ?type=pdf&type=png.
function singleQuery(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(
      400,
      'INVALID_QUERY',
      'Each query parameter must have one value.',
    );
  }
  return value;
}

function parseLimit(value) {
  value = singleQuery(value);
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 200) {
    throw new HttpError(400, 'INVALID_LIMIT', 'limit must be a whole number from 1 to 200.');
  }
  return n;
}

// POST /api/files — upload a file (multipart: tenant_id, file).
// Same file name in the tenant creates a new version.
router.post(
  '/',
  upload.single('file'),
  asBodyMember,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new HttpError(
        400,
        'NO_FILE',
        'Send one file in the "file" field of a multipart form.',
      );
    }
    const result = await uploadFile({
      tenantId: req.tenantId,
      user: req.user,
      originalName: req.file.originalname,
      buffer: req.file.buffer,
    });
    res.status(201).json(result);
  }),
);

// GET /api/files — list files. Query: tenant_id, search, type, sort, limit.
router.get(
  '/',
  asQueryMember,
  asyncHandler(async (req, res) => {
    const files = await listFiles({
      tenantId: req.tenantId,
      search: singleQuery(req.query.search),
      type: singleQuery(req.query.type),
      sort: singleQuery(req.query.sort),
      limit: parseLimit(req.query.limit),
    });
    res.json({ files });
  }),
);

// GET /api/files/recent — latest 20 files in the tenant.
router.get(
  '/recent',
  asQueryMember,
  asyncHandler(async (req, res) => {
    const files = await listFiles({
      tenantId: req.tenantId,
      sort: 'recent',
      limit: 20,
    });
    res.json({ files });
  }),
);

// GET /api/files/:id — file details with uploader name.
router.get(
  '/:id',
  requireFile,
  asyncHandler(async (req, res) => {
    const file = await getFileDetails(req.file);
    res.json({ file });
  }),
);

// GET /api/files/:id/download — download the current version.
router.get(
  '/:id/download',
  requireFile,
  asyncHandler(async (req, res) => {
    const { buffer, fileName, mimeType } = await downloadFile(req.file, req.user);
    res.attachment(fileName);
    res.set('Content-Type', mimeType);
    res.set('Content-Length', String(buffer.length));
    res.set('Cache-Control', 'no-store');
    res.send(buffer);
  }),
);

// GET /api/files/:id/versions — version history, newest first.
router.get(
  '/:id/versions',
  requireFile,
  asyncHandler(async (req, res) => {
    const versions = await listVersions(req.file);
    res.json({ versions });
  }),
);

// POST /api/files/:id/versions/:versionId/restore — make an older version
// current again. The version list does not change.
router.post(
  '/:id/versions/:versionId/restore',
  requireFile,
  asyncHandler(async (req, res) => {
    const versionId = parseUuid(req.params.versionId, 'version id');
    const result = await restoreVersion({
      file: req.file,
      versionId,
      user: req.user,
    });
    res.json(result);
  }),
);

// POST /api/files/:id/share — create a share link for the current version.
router.post(
  '/:id/share',
  requireFile,
  asyncHandler(async (req, res) => {
    const share = await createShare({ file: req.file, user: req.user });
    res.status(201).json({ share });
  }),
);

// DELETE /api/files/:id — delete the file, all versions and storage objects.
router.delete(
  '/:id',
  requireFile,
  asyncHandler(async (req, res) => {
    const result = await deleteFile(req.file, req.user);
    res.json(result);
  }),
);

export default router;
