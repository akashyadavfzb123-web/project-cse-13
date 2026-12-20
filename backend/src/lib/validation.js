import { SYSTEM } from '../config/system.js';
import { HttpError } from './httpError.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseUuid(value, field = 'id') {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    throw new HttpError(400, 'INVALID_ID', `The ${field} must be a valid ID.`);
  }
  return value.trim();
}

export function parseTenantName(value) {
  if (typeof value !== 'string') {
    throw new HttpError(
      400,
      'INVALID_TENANT_NAME',
      'Organization name must be 2 to 80 characters.',
    );
  }
  const name = value.trim();
  if (name.length < 2 || name.length > 80) {
    throw new HttpError(
      400,
      'INVALID_TENANT_NAME',
      'Organization name must be 2 to 80 characters.',
    );
  }
  return name;
}

export function parseFullName(value) {
  if (typeof value !== 'string') {
    throw new HttpError(
      400,
      'INVALID_FULL_NAME',
      'Full name must be 1 to 100 characters.',
    );
  }
  const name = value.trim();
  if (name.length < 1 || name.length > 100) {
    throw new HttpError(
      400,
      'INVALID_FULL_NAME',
      'Full name must be 1 to 100 characters.',
    );
  }
  return name;
}

export function parseEmail(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'INVALID_EMAIL', 'Enter a valid email address.');
  }
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    throw new HttpError(400, 'INVALID_EMAIL', 'Enter a valid email address.');
  }
  return email;
}

export function parsePassword(value) {
  if (typeof value !== 'string' || value.length < 6 || value.length > 72) {
    throw new HttpError(
      400,
      'WEAK_PASSWORD',
      'Password must be 6 to 72 characters.',
    );
  }
  return value;
}

export function parseInviteCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  const length = SYSTEM.inviteCodeLength;
  const pattern = new RegExp(`^[A-Z0-9]{${length}}$`);
  if (!pattern.test(code)) {
    throw new HttpError(
      400,
      'INVALID_INVITE_CODE',
      `Invite code must be ${length} letters or digits.`,
    );
  }
  return code;
}

export function requireObjectBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  return req.body;
}
