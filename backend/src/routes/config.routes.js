import { Router } from 'express';
import { SYSTEM } from '../config/system.js';
import { formatBytes } from '../lib/format.js';

const router = Router();

// GET /api/config — public system parameters for the UI.
router.get('/', (req, res) => {
  res.json({
    storageQuotaBytes: SYSTEM.storageQuotaBytes,
    storageQuotaLabel: formatBytes(SYSTEM.storageQuotaBytes),
    shareLinkExpiryMinutes: SYSTEM.shareLinkExpiryMinutes,
    maxVersionsPerFile: SYSTEM.maxVersionsPerFile,
    maxFileNameLength: SYSTEM.maxFileNameLength,
    allowedExtensions: SYSTEM.allowedExtensions,
    allowedFileTypes: SYSTEM.allowedFileTypes,
    inviteCodeLength: SYSTEM.inviteCodeLength,
    inviteCodeTtlDays: SYSTEM.inviteCodeTtlDays,
    inviteCodeMaxUses: SYSTEM.inviteCodeMaxUses,
  });
});

export default router;
