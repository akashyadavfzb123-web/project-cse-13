import { HttpError } from '../lib/httpError.js';
import { SYSTEM } from '../config/system.js';
import { formatBytes } from '../lib/format.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: 'The requested endpoint does not exist.',
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.code,
      message: err.message,
      ...(err.details || {}),
    });
  }

  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'FILE_TOO_LARGE',
        message: `The file is larger than the ${formatBytes(SYSTEM.storageQuotaBytes)} storage quota.`,
        limit_bytes: SYSTEM.storageQuotaBytes,
      });
    }
    return res.status(400).json({
      error: 'UPLOAD_ERROR',
      message: 'Send one file in the "file" field of a multipart form.',
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'Request body must be valid JSON.',
    });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'BODY_TOO_LARGE',
      message: 'Request body is too large.',
    });
  }

  // Other body-parser errors, such as an unsupported charset (415).
  if (
    err?.expose &&
    Number.isInteger(err?.status) &&
    err.status >= 400 &&
    err.status < 500
  ) {
    return res.status(err.status).json({
      error: err.status === 415 ? 'UNSUPPORTED_MEDIA_TYPE' : 'INVALID_REQUEST',
      message: 'The request body could not be read.',
    });
  }

  console.error('[error]', req.method, req.originalUrl, err);
  return res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'Something went wrong on the server. Please try again.',
  });
}
