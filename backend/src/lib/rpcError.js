import { HttpError, internalError } from './httpError.js';

// Map errors raised by the create_tenant and join_tenant SQL functions.
const RPC_ERRORS = {
  NOT_AUTHENTICATED: [401, 'UNAUTHENTICATED', 'You must log in.'],
  INVALID_TENANT_NAME: [
    400,
    'INVALID_TENANT_NAME',
    'Organization name must be 2 to 80 characters.',
  ],
  INVITE_NOT_FOUND: [404, 'INVITE_NOT_FOUND', 'This invite code is not valid.'],
  INVITE_REVOKED: [410, 'INVITE_REVOKED', 'This invite code was revoked.'],
  INVITE_EXPIRED: [410, 'INVITE_EXPIRED', 'This invite code has expired.'],
  INVITE_EXHAUSTED: [
    410,
    'INVITE_EXHAUSTED',
    'This invite code has reached its use limit.',
  ],
  ALREADY_MEMBER: [
    409,
    'ALREADY_MEMBER',
    'You are already a member of this organization.',
  ],
};

export function mapRpcError(error) {
  const message = String(error?.message || '');
  const known = RPC_ERRORS[message];
  if (known) {
    const [status, code, text] = known;
    return new HttpError(status, code, text);
  }
  return internalError('Could not complete the request. Please try again.');
}
