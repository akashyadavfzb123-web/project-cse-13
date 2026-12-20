import path from 'node:path';
import { SYSTEM } from '../config/system.js';
import { HttpError } from './httpError.js';

const INVALID_TYPE_MESSAGE =
  'Only PDF, PNG, JPG and DOCX files are allowed.';

function startsWithBytes(buffer, bytes) {
  if (buffer.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[i] !== bytes[i]) return false;
  }
  return true;
}

function matchesContent(ext, buffer) {
  if (ext === 'pdf') {
    return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  }
  if (ext === 'png') {
    return startsWithBytes(buffer, [
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  }
  if (ext === 'jpg') {
    return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
  }
  if (ext === 'docx') {
    // DOCX is a ZIP archive that contains word/document.xml.
    return (
      startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) &&
      buffer.includes(Buffer.from('word/document.xml'))
    );
  }
  return false;
}

export function sanitizeFileName(originalName) {
  let name = String(originalName || '').replace(/\\/g, '/');
  name = path.posix.basename(name);
  name = name.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return name;
}

export function getExtension(name) {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toLowerCase();
}

// Check the file name, extension, size and real content bytes.
export function validateUpload({ originalName, buffer }) {
  const name = sanitizeFileName(originalName);
  if (!name) {
    throw new HttpError(400, 'INVALID_FILE_NAME', 'The file name is empty or invalid.');
  }
  if (name.length > SYSTEM.maxFileNameLength) {
    throw new HttpError(
      400,
      'INVALID_FILE_NAME',
      `The file name can be at most ${SYSTEM.maxFileNameLength} characters.`,
    );
  }

  const ext = getExtension(name);
  if (!ext || !SYSTEM.allowedExtensions.includes(ext)) {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      `${INVALID_TYPE_MESSAGE} Your file is ${ext ? `.${ext}` : 'without an extension'}.`,
    );
  }

  if (!buffer || buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'The uploaded file is empty.');
  }

  if (!matchesContent(ext, buffer)) {
    throw new HttpError(
      400,
      'INVALID_FILE_CONTENT',
      `The file content does not match a real .${ext} file. ${INVALID_TYPE_MESSAGE}`,
    );
  }

  return {
    name,
    ext,
    mimeType: SYSTEM.allowedFileTypes[ext].mime,
    sizeBytes: buffer.length,
  };
}
