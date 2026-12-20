export class HttpError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function internalError(
  message = 'Something went wrong on the server. Please try again.',
) {
  return new HttpError(500, 'INTERNAL_ERROR', message);
}

// Wrap async route handlers so errors reach the error handler.
export function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
