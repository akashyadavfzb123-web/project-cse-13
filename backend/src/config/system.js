// Central system parameters for CampusDrive.
// Change a value here and the backend and UI (via GET /api/config) follow it.
// If you change storageQuotaBytes or allowedFileTypes, also update
// supabase/migrations/004_storage.sql to keep the bucket limit in sync.

const MB = 1024 * 1024;

const allowedFileTypes = Object.freeze({
  pdf: Object.freeze({ mime: 'application/pdf', label: 'PDF' }),
  png: Object.freeze({ mime: 'image/png', label: 'PNG' }),
  jpg: Object.freeze({ mime: 'image/jpeg', label: 'JPG' }),
  docx: Object.freeze({
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'DOCX',
  }),
});

export const SYSTEM = Object.freeze({
  storageQuotaBytes: 15 * MB,
  shareLinkExpiryMinutes: 10,
  shareLinkExpiryMs: 10 * 60 * 1000,
  maxVersionsPerFile: 3,
  maxFileNameLength: 200,
  allowedFileTypes,
  allowedExtensions: Object.freeze(Object.keys(allowedFileTypes)),
  allowedMimeTypes: Object.freeze(
    Object.values(allowedFileTypes).map((t) => t.mime),
  ),
  // Invite code rules. inviteCodeLength must match the check in 001_schema.sql.
  inviteCodeLength: 8,
  inviteCodeTtlDays: 7,
  inviteCodeMaxUses: 50,
});

export const MB_BYTES = MB;
