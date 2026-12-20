import { Router } from 'express';
import { asyncHandler } from '../lib/httpError.js';
import { resolveShare } from '../services/shareService.js';

const router = Router();

// GET /s/:token — public download. No login. Errors:
// 404 invalid token, 403 revoked, 410 expired.
router.get(
  '/:token',
  asyncHandler(async (req, res) => {
    const { buffer, fileName, mimeType } = await resolveShare(req.params.token);
    res.attachment(fileName);
    res.set('Content-Type', mimeType);
    res.set('Content-Length', String(buffer.length));
    res.set('Cache-Control', 'no-store');
    res.send(buffer);
  }),
);

export default router;
