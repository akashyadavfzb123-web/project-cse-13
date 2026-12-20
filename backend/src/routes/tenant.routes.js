import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireTenant } from '../middleware/requireTenant.js';
import { HttpError, asyncHandler } from '../lib/httpError.js';
import { parseUuid, requireObjectBody } from '../lib/validation.js';
import {
  createTenant,
  joinTenant,
  listMyTenants,
  getTenant,
  renameTenant,
  deleteTenant,
} from '../services/tenantService.js';
import { getUsage, getUsageBreakdown } from '../services/quotaService.js';
import {
  listMembers,
  removeMember,
  createInvite,
  listInvites,
  revokeInvite,
} from '../services/memberService.js';
import { ACTIVITY_ACTIONS, listActivity } from '../services/activityService.js';

const router = Router();

router.use(requireAuth);

const asMember = requireTenant({ source: 'params', key: 'id', ownerOnly: false });
const asOwner = requireTenant({ source: 'params', key: 'id', ownerOnly: true });

// Activity query values must be single strings.
function singleQuery(value, name) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'INVALID_QUERY', `The ${name} parameter must have one value.`);
  }
  return value;
}

function parseLimit(value) {
  value = singleQuery(value, 'limit');
  if (value === undefined || value === '') return 50;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new HttpError(400, 'INVALID_LIMIT', 'limit must be a whole number from 1 to 100.');
  }
  return n;
}

function parseOffset(value) {
  value = singleQuery(value, 'offset');
  if (value === undefined || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new HttpError(400, 'INVALID_OFFSET', 'offset must be a whole number that is 0 or more.');
  }
  return n;
}

function parseAction(value) {
  value = singleQuery(value, 'action');
  if (value === undefined || value === '') return undefined;
  if (!ACTIVITY_ACTIONS.includes(value)) {
    throw new HttpError(
      400,
      'INVALID_ACTION',
      `action must be one of: ${ACTIVITY_ACTIONS.join(', ')}.`,
    );
  }
  return value;
}

// GET /api/tenants — my tenants.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const tenants = await listMyTenants(req.user.id);
    res.json({ tenants });
  }),
);

// POST /api/tenants — create a tenant. The caller becomes owner.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const tenant = await createTenant({
      accessToken: req.accessToken,
      name: body.name,
    });
    res.status(201).json({ tenant });
  }),
);

// POST /api/tenants/join — join a tenant with an invite code.
router.post(
  '/join',
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const tenant = await joinTenant({
      accessToken: req.accessToken,
      code: body.code,
    });
    res.json({ tenant });
  }),
);

// GET /api/tenants/:id — tenant details and my role.
router.get(
  '/:id',
  asMember,
  asyncHandler(async (req, res) => {
    const tenant = await getTenant(req.tenantId);
    res.json({ tenant: { ...tenant, my_role: req.tenantRole } });
  }),
);

// PATCH /api/tenants/:id — owner: rename.
router.patch(
  '/:id',
  asOwner,
  asyncHandler(async (req, res) => {
    const body = requireObjectBody(req);
    const tenant = await renameTenant(req.tenantId, body.name);
    res.json({ tenant });
  }),
);

// DELETE /api/tenants/:id — owner: delete tenant, files and storage objects.
router.delete(
  '/:id',
  asOwner,
  asyncHandler(async (req, res) => {
    const result = await deleteTenant(req.tenantId);
    res.json(result);
  }),
);

// GET /api/tenants/:id/usage — quota usage.
router.get(
  '/:id/usage',
  asMember,
  asyncHandler(async (req, res) => {
    const usage = await getUsage(req.tenantId);
    res.json({ usage });
  }),
);

// GET /api/tenants/:id/usage/breakdown — storage by file type and top files.
router.get(
  '/:id/usage/breakdown',
  asMember,
  asyncHandler(async (req, res) => {
    const breakdown = await getUsageBreakdown(req.tenantId);
    res.json({ breakdown });
  }),
);

// GET /api/tenants/:id/members — list members.
router.get(
  '/:id/members',
  asMember,
  asyncHandler(async (req, res) => {
    const members = await listMembers(req.tenantId);
    res.json({ members });
  }),
);

// DELETE /api/tenants/:id/members/:userId — owner: remove a member.
router.delete(
  '/:id/members/:userId',
  asOwner,
  asyncHandler(async (req, res) => {
    const targetUserId = parseUuid(req.params.userId, 'user id');
    const result = await removeMember({
      tenantId: req.tenantId,
      targetUserId,
      actorId: req.user.id,
    });
    res.json(result);
  }),
);

// GET /api/tenants/:id/activity — audit log, newest first.
// Query: action, limit (1 to 100, default 50), offset (default 0).
router.get(
  '/:id/activity',
  asMember,
  asyncHandler(async (req, res) => {
    const result = await listActivity({
      tenantId: req.tenantId,
      action: parseAction(req.query.action),
      limit: parseLimit(req.query.limit),
      offset: parseOffset(req.query.offset),
    });
    res.json(result);
  }),
);

// GET /api/tenants/:id/invites — owner: list invite codes.
router.get(
  '/:id/invites',
  asOwner,
  asyncHandler(async (req, res) => {
    const invites = await listInvites(req.tenantId);
    res.json({ invites });
  }),
);

// POST /api/tenants/:id/invites — owner: create an invite code.
router.post(
  '/:id/invites',
  asOwner,
  asyncHandler(async (req, res) => {
    const invite = await createInvite({
      tenantId: req.tenantId,
      userId: req.user.id,
    });
    res.status(201).json({ invite });
  }),
);

// DELETE /api/tenants/:id/invites/:inviteId — owner: revoke an invite code.
router.delete(
  '/:id/invites/:inviteId',
  asOwner,
  asyncHandler(async (req, res) => {
    const inviteId = parseUuid(req.params.inviteId, 'invite id');
    const result = await revokeInvite({ tenantId: req.tenantId, inviteId });
    res.json({ revoked_invite: result });
  }),
);

export default router;
