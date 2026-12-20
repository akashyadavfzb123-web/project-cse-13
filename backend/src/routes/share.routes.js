import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireTenant } from '../middleware/requireTenant.js';
import { asyncHandler } from '../lib/httpError.js';
import { parseUuid } from '../lib/validation.js';
import { listShares, revokeShare } from '../services/shareService.js';

const router = Router();

router.use(requireAuth);

const asQueryMember = requireTenant({ source: 'query', key: 'tenant_id' });

// GET /api/shares?tenant_id=... — active, expired and revoked share links.
router.get(
  '/',
  asQueryMember,
  asyncHandler(async (req, res) => {
    const shares = await listShares({ tenantId: req.tenantId });
    res.json({ shares });
  }),
);

// DELETE /api/shares/:id — revoke a link. Returns 403 on /s/:token after this.
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const shareId = parseUuid(req.params.id, 'share id');
    const revoked = await revokeShare({ shareId, userId: req.user.id });
    res.json({ revoked_share: revoked });
  }),
);

export default router;
