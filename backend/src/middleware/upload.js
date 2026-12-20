import multer from 'multer';
import { SYSTEM } from '../config/system.js';

// Keep the uploaded file in memory. It goes straight to Supabase Storage,
// never to the backend disk.
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SYSTEM.storageQuotaBytes,
    files: 1,
    fields: 10,
    parts: 12,
  },
});
