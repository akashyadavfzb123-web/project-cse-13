import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../lib/httpError.js';
import { requireObjectBody } from '../lib/validation.js';
import { getProfile, updateProfile } from '../services/profileService.js';
import { listMyTenants } from '../services/tenantService.js';

const router = Router();

router.use(requireAuth);

// GET /api/me — profile and my tenants with role.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [profile, tenants] = await Promise.all([
      getProfile(req.user.id),
      listMyTenants(req.user.id),
    ]);
    res.json({
      profile: { ...profile, email: req.user.email || null },
      tenants,
    });
  }),
);

// PATCH /api/me — update full_name and/or avatar_url.
router.patch(
  '/',
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const profile = await updateProfile(req.user.id, body);
    res.json({ profile: { ...profile, email: req.user.email || null } });
  }),
);

export default router;
